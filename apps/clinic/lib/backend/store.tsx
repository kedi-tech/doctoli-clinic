'use client';

/**
 * The clinic console's store against the backend (FRONTEND-API §4.5, §5.6).
 *
 * Same `StoreValue` as the mock. Two differences the screens see:
 * - the member QR is checked by the server (`verify-qr`), which also says
 *   whether this establishment is in the member's insurer's network; the
 *   member it returns is the only member this console ever holds;
 * - a care voucher is issued from the scanned QR itself, not from ids.
 *
 * The server scopes everything to the token's establishment and refuses
 * clinical data to the `accueil` role (403), so the reception desk gets empty
 * consultation, prescription and attestation lists, as on the mock.
 *
 * The clinic endpoints were not observable when this was written (no clinic
 * login), so rows are read defensively.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { IntentKeys, isApiError } from '@doctoli/api-client';
import { CareVoucherError, type CareVoucher } from '@doctoli/domain/care-voucher';
import { ConsultationStatus, type ConsultationRequest, type Severity } from '@doctoli/domain/clinic-consultation';
import type { Beneficiary, InsuredMember, Relation } from '@doctoli/domain/coverage';
import type { MemberQrRejection } from '@doctoli/domain/member-qr';
import { bps, gnf } from '@doctoli/domain/money';
import {
  AttestationStatus,
  expiryFrom,
  type AttestationRequest,
  type PrescriptionLine,
} from '@doctoli/domain/prescription';

import { isDoctor } from '@/lib/directory';
import type { Act, VoucherRecord } from '@/lib/domain/front-desk';
import { useSession } from '@/lib/session';
import { StoreContext, type ClinicPrescription, type QrCheck, type StoreValue } from '@/lib/store';

import { backend } from './client';

type Loose = Record<string, unknown>;

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const obj = (v: unknown): Loose | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Loose) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : ((obj(v)?.items as unknown[] | undefined) ?? []));
const int = (v: unknown) => Math.max(0, Math.round(num(v) ?? 0));
const date = (v: unknown) => {
  const d = typeof v === 'string' ? new Date(v.length === 10 ? `${v}T00:00:00Z` : v) : undefined;
  return d && !Number.isNaN(d.getTime()) ? d : undefined;
};

/* ---------------------------------------------------------------- mappers */

const RELATIONS = new Set(['titulaire', 'conjoint', 'enfant']);
const RIGHTS = new Set(['en_attente', 'verifie', 'refuse', 'expire']);

function toBeneficiary(raw: unknown, fallbackRate: number): Beneficiary | null {
  const b = obj(raw);
  const id = b && str(b.id);
  if (!b || !id) return null;
  const relation = str(b.relation) ?? 'titulaire';
  return {
    id,
    fullName: str(b.fullName) ?? '',
    relation: (RELATIONS.has(relation) ? relation : 'titulaire') as Relation,
    coverageRateBps: bps(Math.min(10_000, int(b.coverageRateBps ?? fallbackRate))),
  };
}

/** The member `verify-qr` returns, as the rights panel renders it. */
function toMember(raw: Loose): { member: InsuredMember; beneficiaryId: string } | null {
  const m = obj(raw.member) ?? raw;
  const id = str(m.id) ?? str(m.memberId);
  if (!id) return null;
  const insurer = obj(m.insurer) ?? obj(raw.insurer);
  const rate = int(m.coverageRateBps);
  const beneficiary = toBeneficiary(raw.beneficiary, rate);
  const beneficiaries = arr(m.beneficiaries).flatMap((b) => toBeneficiary(b, rate) ?? []);
  if (beneficiary && !beneficiaries.some((b) => b.id === beneficiary.id)) beneficiaries.push(beneficiary);
  const annualCeiling = int(m.annualCeiling);
  const remaining = num(raw.remainingCeiling) ?? num(m.remainingCeiling);
  const status = str(raw.rights) ?? str(m.status) ?? 'verifie';
  return {
    member: {
      id,
      insurerId: str(m.insurerId) ?? str(insurer?.id) ?? '',
      insurerName: str(m.insurerName) ?? str(insurer?.name) ?? '',
      companyName: str(m.companyName),
      policyNumber: str(m.policyNumber) ?? '',
      memberNumber: str(m.memberNumber) ?? '',
      validUntil: date(m.validUntil) ?? new Date(Date.now() + 365 * 86_400_000),
      status: (RIGHTS.has(status) ? status : 'verifie') as InsuredMember['status'],
      // When the server gives only what is left, show it as the whole ceiling.
      annualCeiling: gnf(annualCeiling || int(remaining)),
      consumed: gnf(annualCeiling && remaining !== undefined ? Math.max(0, annualCeiling - remaining) : 0),
      beneficiaries,
    },
    beneficiaryId: beneficiary?.id ?? beneficiaries[0]?.id ?? '',
  };
}

const QR_REASONS: Record<string, MemberQrRejection> = {
  qr_malformed: 'malformed',
  qr_bad_signature: 'malformed',
  qr_expired: 'expired',
  qr_replayed: 'expired',
  not_found: 'unknown_member',
  unknown_beneficiary: 'unknown_beneficiary',
  rights_not_verified: 'rights_inactive',
};

const CONSULTATION_STATUSES = new Set<string>(Object.values(ConsultationStatus));

function toConsultation(raw: unknown, clinicId: string): ConsultationRequest | null {
  const c = obj(raw);
  const id = c && str(c.id);
  if (!c || !id) return null;
  const patient = obj(c.patient) ?? obj(c.beneficiary) ?? {};
  const status = (str(c.status) ?? '').toUpperCase();
  const reply = obj(c.reply) ?? obj(arr(c.messages).at(-1));
  const severity = str(c.severity);
  return {
    id,
    clinicId: str(c.clinicId) ?? clinicId,
    createdAt: date(c.createdAt) ?? new Date(),
    patient: {
      id: str(patient.id) ?? '',
      fullName: str(patient.fullName) ?? '',
      dateOfBirth: date(patient.birthDate) ?? new Date('1900-01-01T00:00:00Z'),
      phone: str(patient.phone) ?? '',
      coverageRateBps: int(patient.coverageRateBps ?? c.coverageRateBps),
      insurerName: str(obj(c.insurer)?.name) ?? str(patient.insurerName),
    },
    description: [str(c.motive), str(c.symptoms) ?? str(c.description)].filter(Boolean).join('\n'),
    durationDays: int(c.durationDays),
    severity: (severity === 'legere' || severity === 'severe' ? severity : 'moderee') as Severity,
    temperatureC: num(c.temperatureC),
    knownAllergies: str(c.knownAllergies),
    currentTreatments: str(c.currentTreatments),
    attachmentUris: [],
    status: (CONSULTATION_STATUSES.has(status)
      ? status
      : status === 'ENVOYEE'
        ? ConsultationStatus.NOUVELLE
        : ConsultationStatus.NOUVELLE) as ConsultationRequest['status'],
    assignedTo: str(c.assignedTo) ?? str(obj(c.assignedTo)?.fullName),
    reply: reply && (str(reply.body) ?? str(reply.message))
      ? {
          body: str(reply.body) ?? str(reply.message) ?? '',
          author: str(reply.author) ?? str(reply.authorName) ?? '',
          sentAt: date(reply.sentAt) ?? date(reply.at) ?? date(reply.createdAt) ?? new Date(),
        }
      : undefined,
    issuedPrescriptionId: str(obj(c.prescription)?.id) ?? str(c.prescriptionId),
  };
}

const ATTESTATION_STATUSES = new Set<string>(Object.values(AttestationStatus));

function toAttestation(raw: unknown, clinicId: string): AttestationRequest | null {
  const a = obj(raw);
  const id = a && str(a.id);
  if (!a || !id) return null;
  const patient = obj(a.patient) ?? obj(a.beneficiary) ?? {};
  const rx = obj(a.prescription) ?? {};
  const status = str(a.status) ?? 'en_attente';
  return {
    id,
    clinicId,
    orderId: str(a.orderId) ?? '',
    pharmacyName: str(obj(a.pharmacy)?.name) ?? str(a.pharmacyName) ?? '',
    patientName: str(patient.fullName) ?? str(a.patientName) ?? '',
    patientDateOfBirth: date(patient.birthDate) ?? new Date('1900-01-01T00:00:00Z'),
    claimedPrescriberName: str(rx.prescriberName) ?? str(a.prescriberName),
    claimedPrescribedOn: date(rx.issuedAt) ?? date(a.issuedAt),
    insurerName: str(obj(a.insurer)?.name) ?? str(a.insurerName) ?? '',
    requestedAt: date(a.requestedAt) ?? date(a.createdAt) ?? new Date(),
    status: (ATTESTATION_STATUSES.has(status) ? status : 'en_attente') as AttestationRequest['status'],
    decidedAt: date(a.decidedAt),
    decidedBy: str(a.decidedBy),
    reason: str(a.reason),
  };
}

function toVoucherRecord(raw: unknown, establishmentName: string): VoucherRecord | null {
  const v = obj(raw);
  const id = v && str(v.id);
  if (!v || !id) return null;
  const beneficiary = obj(v.beneficiary) ?? {};
  const status = str(v.status);
  const relation = str(beneficiary.relation) ?? 'titulaire';
  const voucher: CareVoucher = {
    id,
    memberId: str(v.memberId) ?? str(obj(v.member)?.id) ?? '',
    beneficiaryId: str(v.beneficiaryId) ?? str(beneficiary.id) ?? '',
    establishmentId: str(v.establishmentId) ?? '',
    act: str(v.actLabel) ?? str(v.label) ?? str(v.act) ?? '',
    tariff: gnf(int(v.tariff)),
    insurerShare: gnf(int(v.insurerShare)),
    patientShare: gnf(int(v.patientShare)),
    issuedAt: date(v.issuedAt) ?? date(v.createdAt) ?? new Date(),
    status: status === 'utilise' || status === 'annule' ? status : 'emis',
  };
  return {
    voucher,
    patientName: str(beneficiary.fullName) ?? str(v.patientName) ?? '',
    relation: (RELATIONS.has(relation) ? relation : 'titulaire') as Relation,
    insurerName: str(obj(v.insurer)?.name) ?? str(v.insurerName) ?? '',
    establishmentName: str(obj(v.establishment)?.name) ?? establishmentName,
  };
}

/** The app's prescription lines in the body the server validates. */
function toServerLines(lines: PrescriptionLine[]) {
  return lines.map((l) => ({
    name: l.label.slice(0, 160),
    quantity: 1,
    dosage: [l.posology, l.durationDays ? `${l.durationDays} jours` : ''].filter(Boolean).join(', ').slice(0, 160),
  }));
}

/* ------------------------------------------------------------------ store */

const RELOAD_MS = 20_000;
const intents = new IntentKeys();

function refusal(error: unknown): never {
  if (isApiError(error)) throw new CareVoucherError(error.message);
  throw error;
}

export function BackendStoreProvider({ children }: { children: React.ReactNode }) {
  const { session } = useSession();
  const account = session?.account;
  const clinic = session?.clinic;
  const clinicId = clinic?.id ?? '';
  const clinicName = clinic?.name ?? '';
  const doctor = account && isDoctor(account) ? account : undefined;

  const [consultations, setConsultations] = useState<ConsultationRequest[]>([]);
  const [attestations, setAttestations] = useState<AttestationRequest[]>([]);
  const [vouchers, setVouchers] = useState<VoucherRecord[]>([]);
  const [acts, setActs] = useState<Act[]>([]);
  const [members, setMembers] = useState<InsuredMember[]>([]);
  // The server has no prescription list: those issued from this console, this session.
  const [prescriptions, setPrescriptions] = useState<ClinicPrescription[]>([]);
  // The QR each verified member was scanned with: a voucher is issued against it.
  const qrByMember = useRef(new Map<string, string>());

  const reload = useCallback(async () => {
    const { http } = backend;
    const clinical = !!doctor;
    const [c, a, v, x] = await Promise.all([
      clinical ? http.get<unknown>('/clinic/consultations').catch(() => undefined) : Promise.resolve([]),
      clinical ? http.get<unknown>('/clinic/attestations').catch(() => undefined) : Promise.resolve([]),
      http.get<unknown>('/clinic/vouchers').catch(() => undefined),
      http.get<unknown>('/clinic/acts').catch(() => undefined),
    ]);
    if (c !== undefined) setConsultations(arr(c).flatMap((r) => toConsultation(r, clinicId) ?? []));
    if (a !== undefined) setAttestations(arr(a).flatMap((r) => toAttestation(r, clinicId) ?? []));
    if (v !== undefined) {
      setVouchers(
        arr(v)
          .flatMap((r) => toVoucherRecord(r, clinicName) ?? [])
          .sort((p, q) => q.voucher.issuedAt.getTime() - p.voucher.issuedAt.getTime()),
      );
    }
    if (x !== undefined) {
      setActs(
        arr(x).flatMap((r) => {
          const o = obj(r);
          const code = o && (str(o.act) ?? str(o.code));
          return o && code ? [{ code, label: str(o.label) ?? code, tariff: gnf(int(o.tariff)) }] : [];
        }),
      );
    }
  }, [doctor, clinicId, clinicName]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- an external load: state is set once the server answers
    void reload();
    const timer = setInterval(() => void reload(), RELOAD_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const value = useMemo<StoreValue>(() => {
    const { http } = backend;
    const consultation = (id: string) => `/clinic/consultations/${encodeURIComponent(id)}`;

    const recordPrescription = (raw: unknown, input: { lines: PrescriptionLine[]; diagnosis: string; validityDays: number; consultationId?: string; voucherId?: string; patientName: string; patientId: string }): ClinicPrescription => {
      const r = obj(raw) ?? {};
      const issuedAt = date(r.issuedAt) ?? date(r.createdAt) ?? new Date();
      const prescription: ClinicPrescription = {
        id: str(r.id) ?? `rx-${issuedAt.getTime()}`,
        consultationId: input.consultationId,
        voucherId: input.voucherId,
        patientId: input.patientId,
        patientName: input.patientName,
        clinicId,
        clinicName,
        prescriberName: doctor?.name ?? '',
        prescriberLicence: doctor?.licence ?? '',
        issuedAt,
        expiresAt: date(r.expiresAt) ?? expiryFrom(issuedAt, input.validityDays),
        lines: input.lines,
        diagnosis: input.diagnosis || undefined,
      };
      setPrescriptions((current) => [prescription, ...current]);
      return prescription;
    };

    return {
      consultations: doctor ? consultations : [],
      prescriptions: doctor ? prescriptions : [],
      attestations: doctor ? attestations : [],
      members,
      vouchers,
      acts,

      async checkMemberQr(raw): Promise<QrCheck> {
        try {
          const res = await http.post<Loose>('/clinic/front-desk/verify-qr', { qr: raw });
          const found = toMember(res ?? {});
          if (!found) return { ok: false, reason: 'unknown_member' };
          qrByMember.current.set(found.member.id, raw);
          setMembers((current) => [found.member, ...current.filter((m) => m.id !== found.member.id)]);
          const inNetwork = res.inNetwork !== false;
          return {
            ok: true,
            memberId: found.member.id,
            beneficiaryId: found.beneficiaryId,
            network: inNetwork
              ? { ok: true }
              : { ok: false, message: str(res.networkMessage) ?? `Cet établissement n’est pas dans le réseau de ${found.member.insurerName}.` },
          };
        } catch (error) {
          if (!isApiError(error)) throw error;
          return { ok: false, reason: QR_REASONS[error.code] ?? 'malformed', message: error.message };
        }
      },

      async issueCareVoucher({ memberId, actCode }) {
        const qr = qrByMember.current.get(memberId);
        if (!qr) throw new CareVoucherError('Scannez à nouveau le QR de l’assuré.');
        try {
          const raw = await intents.run(`voucher:${qr}:${actCode}`, (key) =>
            http.post<unknown>('/clinic/vouchers', { qr, act: actCode }, { idempotencyKey: key }),
          );
          // A QR serves once: the next voucher needs a fresh scan.
          qrByMember.current.delete(memberId);
          const record = toVoucherRecord(raw, clinicName);
          if (!record) throw new CareVoucherError('Réponse inattendue du serveur.');
          setVouchers((current) => [record, ...current.filter((v) => v.voucher.id !== record.voucher.id)]);
          void reload();
          return record;
        } catch (error) {
          return refusal(error);
        }
      },

      async issueVoucherPrescription({ voucherId, memberQr, diagnosis, validityDays, lines }) {
        const voucher = vouchers.find((v) => v.voucher.id === voucherId);
        // The server identifies the patient by a QR or a teleconsultation,
        // never by the voucher alone; it checks the voucher is theirs.
        if (!memberQr) throw new CareVoucherError('Scannez le QR de l’assuré pour délivrer l’ordonnance.');
        try {
          const raw = await http.post<unknown>('/clinic/prescriptions', {
            qr: memberQr,
            voucherId,
            lines: toServerLines(lines),
          });
          return recordPrescription(raw, {
            lines,
            diagnosis,
            validityDays,
            voucherId,
            patientName: voucher?.patientName ?? '',
            patientId: voucher?.voucher.beneficiaryId ?? '',
          });
        } catch (error) {
          return refusal(error);
        }
      },

      async claim(id) {
        await http.post(`${consultation(id)}/triage`, { priority: 'normale', flags: [] }).catch(refusal);
        await reload();
      },

      async reply(id, body) {
        await http.post(`${consultation(id)}/reply`, { message: body }).catch(refusal);
        await reload();
      },

      async referToEmergency(id, body) {
        await http.post(`${consultation(id)}/triage`, { priority: 'urgente', flags: ['urgence'] }).catch(() => undefined);
        await http.post(`${consultation(id)}/reply`, { message: body, close: true }).catch(refusal);
        await reload();
      },

      async close(id) {
        await http
          .post(`${consultation(id)}/reply`, { message: 'Consultation clôturée.', close: true })
          .catch(refusal);
        await reload();
      },

      async issuePrescription({ consultationId, diagnosis, validityDays, lines, replyBody }) {
        const request = consultations.find((c) => c.id === consultationId);
        try {
          await http.post(`${consultation(consultationId)}/reply`, {
            message: [replyBody, diagnosis ? `Diagnostic : ${diagnosis}` : ''].filter(Boolean).join('\n\n'),
            prescription: { lines: toServerLines(lines) },
          });
        } catch (error) {
          return refusal(error);
        }
        await reload();
        return recordPrescription(
          {},
          {
            lines,
            diagnosis,
            validityDays,
            consultationId,
            patientName: request?.patient.fullName ?? '',
            patientId: request?.patient.id ?? '',
          },
        );
      },

      async decideAttestation(id, approved) {
        // The server records the decision only; a refusal's reason is not stored there.
        await http.post(`/clinic/attestations/${encodeURIComponent(id)}/decision`, { approved }).catch(refusal);
        await reload();
      },
    };
  }, [doctor, consultations, prescriptions, attestations, members, vouchers, acts, clinicId, clinicName, reload]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
