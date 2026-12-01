'use client';

/**
 * The clinic's mock server, held in a client context.
 *
 * Same role as the pharmacy's `api/mock/store`: one place holds whole records
 * and hands out what a screen may see. When the real API arrives this becomes
 * a fetch layer and the components above it do not change, because they only
 * ever call the functions on this context.
 *
 * Everything read here is scoped to the signed-in doctor's clinic, and
 * everything written is signed with that doctor. Neither is a screen's
 * decision: the filtering happens once, here, so a page added later cannot
 * forget it and quietly show one clinic another's patients.
 */

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

import { USE_BACKEND } from '@/lib/backend/client';
import { BackendStoreProvider } from '@/lib/backend/store';
import { verifyMemberQr, type MemberQrRejection } from '@doctoli/domain/member-qr';

import type { InsuredMember } from '@doctoli/domain/coverage';
import { ConsultationStatus, type ConsultationRequest } from '@doctoli/domain/clinic-consultation';
import { gnf } from '@doctoli/domain/money';
import {
  AttestationStatus,
  DispensingClass,
  expiryFrom,
  type AttestationRequest,
  type Prescription,
  type PrescriptionLine,
} from '@doctoli/domain/prescription';
import { clinicById, DOCTORS, isDoctor } from '@/lib/directory';
import {
  issueAndRecord,
  lookupMember,
  type NetworkCheck,
  SEED_MEMBERS,
  tariffsFor,
  type Act,
  type FrontDeskState,
  type VoucherRecord,
} from '@/lib/domain/front-desk';
import { useSession } from '@/lib/session';

/**
 * The clinic's prescription record: the shared one, plus the care voucher it
 * was written against when it came from a visit at reception rather than a
 * teleconsultation.
 */
export type ClinicPrescription = Prescription & { voucherId?: string };

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/** The author of the seeded history, so it reads as somebody's work. */
const SEED_AUTHOR = DOCTORS[0];
const SEED_CLINIC = clinicById(SEED_AUTHOR.clinicId)!;
/** A second clinic's traffic, so the scoping is visible rather than asserted. */
const OTHER_DOCTOR = DOCTORS[2];

const SEED_CONSULTATIONS: ConsultationRequest[] = [
  {
    id: 'cons-1041',
    clinicId: 'cl-ambroise',
    createdAt: minutesAgo(8),
    patient: {
      id: 'pat-1',
      fullName: 'Mariama Condé',
      dateOfBirth: new Date('1994-06-21'),
      phone: '622110044',
      coverageRateBps: 8000,
      insurerName: 'NSIA Assurances',
    },
    description:
      'Depuis avant-hier j’ai mal à la gorge, j’ai du mal à avaler et j’ai de la fièvre le soir. Pas de toux.',
    durationDays: 2,
    severity: 'moderee',
    temperatureC: 38.4,
    knownAllergies: 'Aucune connue',
    attachmentUris: [],
    status: ConsultationStatus.NOUVELLE,
  },
  {
    id: 'cons-1042',
    clinicId: 'cl-ambroise',
    createdAt: minutesAgo(23),
    patient: {
      id: 'pat-2',
      fullName: 'Ousmane Baldé',
      dateOfBirth: new Date('1971-01-09'),
      phone: '628774411',
      coverageRateBps: 0,
    },
    description:
      'J’ai une douleur dans la poitrine depuis ce matin et je suis essoufflé quand je monte les escaliers.',
    durationDays: 1,
    severity: 'severe',
    currentTreatments: 'Amlodipine 5mg le matin',
    attachmentUris: [],
    status: ConsultationStatus.NOUVELLE,
  },
  {
    id: 'cons-1043',
    clinicId: 'cl-ambroise',
    createdAt: hoursAgo(2),
    patient: {
      id: 'pat-3',
      fullName: 'Kadiatou Sow',
      dateOfBirth: new Date('2002-11-30'),
      phone: '664220099',
      coverageRateBps: 7000,
      insurerName: 'Activa Assurances',
    },
    description:
      'J’ai des boutons qui grattent sur les bras depuis une semaine, ça s’étend un peu. J’ai mis de la pommade sans résultat.',
    durationDays: 7,
    severity: 'legere',
    attachmentUris: ['https://images.unsplash.com/photo-1631815589068-dc4c1e0b3b1a?w=800'],
    status: ConsultationStatus.EN_EXAMEN,
    assignedTo: SEED_AUTHOR.name,
  },
  {
    id: 'cons-1039',
    clinicId: 'cl-ambroise',
    createdAt: hoursAgo(26),
    patient: {
      id: 'pat-4',
      fullName: 'Sékou Touré',
      dateOfBirth: new Date('1988-03-14'),
      phone: '621993377',
      coverageRateBps: 8000,
      insurerName: 'NSIA Assurances',
    },
    description: 'Diarrhée depuis 3 jours, pas de sang, je bois beaucoup d’eau. Fatigue.',
    durationDays: 3,
    severity: 'moderee',
    temperatureC: 37.6,
    attachmentUris: [],
    status: ConsultationStatus.ORDONNANCE_EMISE,
    reply: {
      body: 'Réhydratation orale prioritaire. Ordonnance jointe. Consultez si sang dans les selles ou fièvre > 39°C.',
      author: SEED_AUTHOR.name,
      sentAt: hoursAgo(25),
    },
    issuedPrescriptionId: 'ord-2201',
  },
  {
    // Addressed to Pasteur. Dr. Camara and Dr. Bah must never see this row.
    id: 'cons-1044',
    clinicId: 'cl-pasteur',
    createdAt: minutesAgo(14),
    patient: {
      id: 'pat-5',
      fullName: 'Alpha Oumar Barry',
      dateOfBirth: new Date('1996-05-08'),
      phone: '620887744',
      coverageRateBps: 0,
    },
    description:
      'Migraine depuis deux jours, la lumière me gêne, j’ai vomi une fois ce matin. Pas de fièvre.',
    durationDays: 2,
    severity: 'moderee',
    attachmentUris: [],
    status: ConsultationStatus.NOUVELLE,
  },
];

const SEED_PRESCRIPTIONS: ClinicPrescription[] = [
  {
    id: 'ord-2201',
    consultationId: 'cons-1039',
    patientId: 'pat-4',
    patientName: 'Sékou Touré',
    clinicId: SEED_CLINIC.id,
    clinicName: SEED_CLINIC.name,
    prescriberName: SEED_AUTHOR.name,
    prescriberLicence: SEED_AUTHOR.licence,
    issuedAt: hoursAgo(25),
    expiresAt: expiryFrom(hoursAgo(25), 30),
    diagnosis: 'Gastro-entérite aiguë probable',
    lines: [
      {
        id: 'pl-1',
        label: 'SRO — sels de réhydratation orale',
        dispensingClass: DispensingClass.LIBRE,
        posology: '1 sachet dans 1L d’eau, après chaque selle liquide',
        durationDays: 3,
        indicativeUnitPrice: gnf(9_000),
      },
      {
        id: 'pl-2',
        label: 'Paracétamol 500mg',
        dispensingClass: DispensingClass.LIBRE,
        posology: '1 comprimé × 3/jour si douleur ou fièvre',
        durationDays: 3,
        indicativeUnitPrice: gnf(12_000),
      },
    ],
    sentToPharmacy: {
      pharmacyName: 'Pharmacie Démo du Port',
      sentAt: hoursAgo(24),
      orderId: 'DOC-4415',
    },
  },
  {
    id: 'ord-2198',
    patientId: 'pat-9',
    patientName: 'Hadja Kadiatou Camara',
    clinicId: OTHER_DOCTOR.clinicId,
    clinicName: clinicById(OTHER_DOCTOR.clinicId)!.name,
    prescriberName: OTHER_DOCTOR.name,
    prescriberLicence: OTHER_DOCTOR.licence,
    issuedAt: hoursAgo(30),
    expiresAt: expiryFrom(hoursAgo(30), 90),
    diagnosis: 'Hypertension artérielle — renouvellement',
    lines: [
      {
        id: 'pl-9',
        label: 'Amlodipine 5mg',
        dispensingClass: DispensingClass.LISTE_I,
        posology: '1 comprimé le matin',
        durationDays: 90,
        indicativeUnitPrice: gnf(52_000),
      },
    ],
  },
];

const SEED_ATTESTATIONS: AttestationRequest[] = [
  {
    id: 'att-771',
    clinicId: 'cl-ambroise',
    orderId: 'DOC-4417',
    pharmacyName: 'Pharmacie Démo du Port',
    patientName: 'Aïssatou Barry',
    patientDateOfBirth: new Date('1991-04-12'),
    claimedPrescriberName: 'Dr. Camara',
    claimedPrescribedOn: hoursAgo(3),
    prescriptionImageUri: 'https://images.unsplash.com/photo-1583912267550-d6c2ac3196c0?w=900',
    insurerName: 'NSIA Assurances',
    requestedAt: minutesAgo(5),
    status: AttestationStatus.EN_ATTENTE,
  },
  {
    id: 'att-770',
    clinicId: 'cl-ambroise',
    orderId: 'DOC-4409',
    pharmacyName: 'Pharmacie Madina Centre',
    patientName: 'Thierno Diallo',
    patientDateOfBirth: new Date('1979-09-02'),
    claimedPrescriberName: 'Dr. Sylla',
    claimedPrescribedOn: hoursAgo(50),
    insurerName: 'Activa Assurances',
    requestedAt: hoursAgo(20),
    status: AttestationStatus.CONFIRMEE,
    decidedAt: hoursAgo(19),
    decidedBy: SEED_AUTHOR.name,
  },
  {
    id: 'att-769',
    clinicId: 'cl-pasteur',
    orderId: 'DOC-4402',
    pharmacyName: 'Pharmacie Ratoma',
    patientName: 'Hadja Kadiatou Camara',
    patientDateOfBirth: new Date('1962-12-01'),
    claimedPrescriberName: 'Dr. Sylla',
    claimedPrescribedOn: hoursAgo(30),
    insurerName: 'NSIA Assurances',
    requestedAt: hoursAgo(4),
    status: AttestationStatus.EN_ATTENTE,
  },
];

export type StoreValue = {
  /**
   * Already filtered to the signed-in account's clinic, and empty for the front
   * desk: reception has no clinical reason to hold a consultation, a diagnosis
   * or a prescription, so none is ever handed to its screens.
   */
  consultations: ConsultationRequest[];
  prescriptions: ClinicPrescription[];
  attestations: AttestationRequest[];
  /** Every insured member this console can check a QR against. */
  members: InsuredMember[];
  /** This establishment's vouchers, newest first. */
  vouchers: VoucherRecord[];
  /** This establishment's act tariffs. */
  acts: Act[];
  /**
   * Checks a scanned member QR. On the mock, against the members held here;
   * against the server, by `verify-qr`, which also gives the network verdict.
   */
  checkMemberQr: (raw: string) => Promise<QrCheck>;
  /** Throws `CareVoucherError` with a French message on refusal. */
  issueCareVoucher: (input: { memberId: string; beneficiaryId: string; actCode: string }) => Promise<VoucherRecord>;
  /** An e-prescription written after a visit, linked to its voucher. Doctors only. */
  issueVoucherPrescription: (input: {
    voucherId: string;
    /**
     * The patient's member QR, scanned at the moment of issuing: the server
     * finds the patient through it (it expires after 120 s, so the one the
     * front desk scanned for the voucher is long gone). The mock ignores it.
     */
    memberQr?: string;
    diagnosis: string;
    validityDays: number;
    lines: PrescriptionLine[];
  }) => Promise<ClinicPrescription>;
  claim: (id: string) => Promise<void>;
  reply: (id: string, body: string) => Promise<void>;
  referToEmergency: (id: string, body: string) => Promise<void>;
  close: (id: string) => Promise<void>;
  issuePrescription: (input: {
    consultationId: string;
    diagnosis: string;
    validityDays: number;
    lines: PrescriptionLine[];
    replyBody: string;
  }) => Promise<Prescription>;
  decideAttestation: (id: string, approved: boolean, reason?: string) => Promise<void>;
};

/** The verdict on a scanned member QR. `message` is the server's, when there is one. */
export type QrCheck =
  | { ok: true; memberId: string; beneficiaryId: string; network?: NetworkCheck }
  | { ok: false; reason: MemberQrRejection; message?: string };

export const StoreContext = createContext<StoreValue | null>(null);

/** The mock decides on the spot; the context exposes every action as async, like the server. */
type Sync<F> = F extends (...args: infer A) => Promise<infer R> ? (...args: A) => R : never;

/** The in-browser mock: seeded data, rules applied here. */
function MockStoreProvider({ children }: { children: React.ReactNode }) {
  const [consultations, setConsultations] = useState(SEED_CONSULTATIONS);
  const [prescriptions, setPrescriptions] = useState(SEED_PRESCRIPTIONS);
  const [attestations, setAttestations] = useState(SEED_ATTESTATIONS);
  const [frontDesk, setFrontDesk] = useState<FrontDeskState>(() => ({
    members: SEED_MEMBERS,
    vouchers: [],
  }));
  // The latest front-desk state, updated synchronously on every issue, so two
  // vouchers issued before a re-render chain from each other instead of the
  // second overwriting the first (and its ceiling consumption).
  const frontDeskRef = useRef(frontDesk);

  // This provider only ever mounts inside the auth gate, so there is always an
  // account; the fallback exists to satisfy the type, not to be used.
  const { session } = useSession();
  const account = session?.account ?? SEED_AUTHOR;
  const doctor = isDoctor(account) ? account : SEED_AUTHOR;
  const clinical = isDoctor(account);
  const clinic = session?.clinic ?? SEED_CLINIC;

  const patch = useCallback((id: string, fn: (c: ConsultationRequest) => ConsultationRequest) => {
    setConsultations((current) => current.map((c) => (c.id === id ? fn(c) : c)));
  }, []);

  const claim = useCallback(
    (id: string) => {
      // Claiming is what stops two doctors at the same clinic answering the
      // same request; it is not a lock, just a visible "someone has this".
      patch(id, (c) =>
        c.status === ConsultationStatus.NOUVELLE
          ? { ...c, status: ConsultationStatus.EN_EXAMEN, assignedTo: doctor.name }
          : c,
      );
    },
    [patch, doctor],
  );

  const reply = useCallback(
    (id: string, body: string) => {
      patch(id, (c) => ({
        ...c,
        status: ConsultationStatus.REPONDUE,
        reply: { body, author: doctor.name, sentAt: new Date() },
      }));
    },
    [patch, doctor],
  );

  const referToEmergency = useCallback(
    (id: string, body: string) => {
      patch(id, (c) => ({
        ...c,
        status: ConsultationStatus.ORIENTEE_URGENCE,
        reply: { body, author: doctor.name, sentAt: new Date() },
      }));
    },
    [patch, doctor],
  );

  const close = useCallback(
    (id: string) => {
      patch(id, (c) => ({ ...c, status: ConsultationStatus.CLOTUREE }));
    },
    [patch],
  );

  const issuePrescription = useCallback<Sync<StoreValue['issuePrescription']>>(
    ({ consultationId, diagnosis, validityDays, lines, replyBody }) => {
      const consultation = consultations.find((c) => c.id === consultationId);
      if (!consultation) throw new Error(`Unknown consultation ${consultationId}`);
      if (consultation.clinicId !== clinic.id) {
        // Belt and braces: the screens only ever show this doctor's clinic, and
        // the write refuses anything else regardless.
        throw new Error('Cette consultation appartient à une autre clinique');
      }

      const issuedAt = new Date();
      const prescription: Prescription = {
        id: `ord-${Math.floor(Math.random() * 9000) + 1000}`,
        consultationId,
        patientId: consultation.patient.id,
        patientName: consultation.patient.fullName,
        clinicId: clinic.id,
        clinicName: clinic.name,
        prescriberName: doctor.name,
        prescriberLicence: doctor.licence,
        issuedAt,
        expiresAt: expiryFrom(issuedAt, validityDays),
        diagnosis,
        lines,
      };

      setPrescriptions((current) => [prescription, ...current]);
      patch(consultationId, (c) => ({
        ...c,
        status: ConsultationStatus.ORDONNANCE_EMISE,
        issuedPrescriptionId: prescription.id,
        reply: { body: replyBody, author: doctor.name, sentAt: issuedAt },
      }));
      return prescription;
    },
    [consultations, patch, doctor, clinic],
  );

  const issueCareVoucher = useCallback<Sync<StoreValue['issueCareVoucher']>>(
    ({ memberId, beneficiaryId, actCode }) => {
      // Computed from the ref, outside the setter, so a refusal throws to the
      // caller instead of inside React's update queue.
      const { state, record } = issueAndRecord(frontDeskRef.current, {
        role: account.role,
        clinic,
        memberId,
        beneficiaryId,
        actCode,
        now: new Date(),
        id: `BON-${Date.now().toString(36).toUpperCase().slice(-6)}`,
      });
      frontDeskRef.current = state;
      setFrontDesk(state);
      return record;
    },
    [account, clinic],
  );

  const issueVoucherPrescription = useCallback<Sync<StoreValue['issueVoucherPrescription']>>(
    ({ voucherId, diagnosis, validityDays, lines }) => {
      if (!clinical) throw new Error('Seul un médecin peut rédiger une ordonnance');
      const record = frontDeskRef.current.vouchers.find((v) => v.voucher.id === voucherId);
      if (!record || record.voucher.establishmentId !== clinic.id) {
        throw new Error(`Bon de prise en charge inconnu : ${voucherId}`);
      }
      const issuedAt = new Date();
      const prescription: ClinicPrescription = {
        id: `ord-${Math.floor(Math.random() * 9000) + 1000}`,
        voucherId,
        patientId: record.voucher.beneficiaryId,
        patientName: record.patientName,
        clinicId: clinic.id,
        clinicName: clinic.name,
        prescriberName: doctor.name,
        prescriberLicence: doctor.licence,
        issuedAt,
        expiresAt: expiryFrom(issuedAt, validityDays),
        diagnosis,
        lines,
      };
      setPrescriptions((current) => [prescription, ...current]);
      return prescription;
    },
    [clinical, clinic, doctor],
  );

  const decideAttestation = useCallback<Sync<StoreValue['decideAttestation']>>(
    (id, approved, reason) => {
      setAttestations((current) =>
        current.map((a) =>
          a.id === id && a.clinicId === clinic.id
            ? {
                ...a,
                status: approved ? AttestationStatus.CONFIRMEE : AttestationStatus.REFUSEE,
                decidedAt: new Date(),
                decidedBy: doctor.name,
                reason,
              }
            : a,
        ),
      );
    },
    [doctor, clinic],
  );

  /**
   * The scoping, applied once. Screens receive lists that already contain only
   * their own clinic's records, so no page can forget the filter.
   */
  const visible = useMemo(
    () => ({
      consultations: clinical ? consultations.filter((c) => c.clinicId === clinic.id) : [],
      prescriptions: clinical ? prescriptions.filter((p) => p.clinicId === clinic.id) : [],
      attestations: clinical ? attestations.filter((a) => a.clinicId === clinic.id) : [],
      members: frontDesk.members,
      vouchers: frontDesk.vouchers.filter((v) => v.voucher.establishmentId === clinic.id),
      acts: tariffsFor(clinic),
    }),
    [clinical, consultations, prescriptions, attestations, frontDesk, clinic],
  );

  const value = useMemo(
    () => ({
      ...visible,
      checkMemberQr: async (raw: string): Promise<QrCheck> => {
        // Checked against the clock at the moment of the scan: a code older
        // than 120 s is refused, whatever the camera took to read it.
        const result = verifyMemberQr(raw, Date.now(), lookupMember(visible.members));
        return result.ok
          ? { ok: true, memberId: result.member.id, beneficiaryId: result.beneficiary.id }
          : { ok: false, reason: result.reason };
      },
      claim: async (...args: Parameters<typeof claim>) => claim(...args),
      reply: async (...args: Parameters<typeof reply>) => reply(...args),
      referToEmergency: async (...args: Parameters<typeof referToEmergency>) => referToEmergency(...args),
      close: async (...args: Parameters<typeof close>) => close(...args),
      issuePrescription: async (...args: Parameters<typeof issuePrescription>) => issuePrescription(...args),
      decideAttestation: async (...args: Parameters<typeof decideAttestation>) => decideAttestation(...args),
      issueCareVoucher: async (...args: Parameters<typeof issueCareVoucher>) => issueCareVoucher(...args),
      issueVoucherPrescription: async (...args: Parameters<typeof issueVoucherPrescription>) => issueVoucherPrescription(...args),
    }),
    [
      visible,
      claim,
      reply,
      referToEmergency,
      close,
      issuePrescription,
      decideAttestation,
      issueCareVoucher,
      issueVoucherPrescription,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Mock unless `NEXT_PUBLIC_API_URL` is set; then the backend (FRONTEND-API §4.5). */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return USE_BACKEND ? <BackendStoreProvider>{children}</BackendStoreProvider> : <MockStoreProvider>{children}</MockStoreProvider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside a StoreProvider');
  return value;
}
