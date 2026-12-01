/**
 * Reception: the insured-member registry this console checks QR codes against,
 * each establishment's act tariffs, and voucher issuance.
 *
 * Pure TypeScript with no React, so the rules run under node in tests and the
 * client store only holds the state they return.
 *
 * Member and beneficiary ids follow the patient app exactly
 * (apps/patient/src/api/mock/member.ts): the member is `mem-<memberNumber>`
 * and beneficiaries are `<memberNumber>-0` (titulaire), `-1` (conjoint),
 * `-2` (enfant). That is what lets the QR on the patient's phone verify here.
 */

import {
  CareVoucherError,
  issueVoucher,
  type CareVoucher,
} from '@doctoli/domain/care-voucher';
import { findBeneficiary, type InsuredMember, type Relation } from '@doctoli/domain/coverage';
import { BPS_DENOMINATOR, bps, gnf, type Bps, type Gnf } from '@doctoli/domain/money';

import type { Clinic } from '@/lib/directory';
import { canIssueVoucher, type Role } from '@/lib/domain/access';

/* ----------------------------------------------------------------- members */

const ANNUAL_CEILING = gnf(2_000_000);
const VALID_UNTIL = new Date('2027-12-31T23:59:59Z');

export const SEED_MEMBERS: InsuredMember[] = [
  {
    id: 'mem-MDC-2026-00417',
    insurerId: 'ins-mdc',
    insurerName: 'Mutuelle Démo Conakry',
    policyNumber: 'MDC-2026-00417',
    memberNumber: 'MDC-2026-00417',
    validUntil: VALID_UNTIL,
    status: 'verifie',
    annualCeiling: ANNUAL_CEILING,
    consumed: gnf(0),
    beneficiaries: [
      { id: 'MDC-2026-00417-0', fullName: 'Diaby Ibrahim', relation: 'titulaire', coverageRateBps: bps(8000) },
      { id: 'MDC-2026-00417-1', fullName: 'Mamadou Saliou Diallo', relation: 'conjoint', coverageRateBps: bps(8000) },
      { id: 'MDC-2026-00417-2', fullName: 'Aliou Diallo', relation: 'enfant', coverageRateBps: bps(5000) },
    ],
  },
  {
    id: 'mem-ADK-2026-00128',
    insurerId: 'ins-adk',
    insurerName: 'Assurance Démo Kaloum',
    policyNumber: 'ADK-2026-00128',
    memberNumber: 'ADK-2026-00128',
    validUntil: VALID_UNTIL,
    status: 'verifie',
    annualCeiling: ANNUAL_CEILING,
    consumed: gnf(0),
    beneficiaries: [
      { id: 'ADK-2026-00128-0', fullName: 'Sekou Keita', relation: 'titulaire', coverageRateBps: bps(7000) },
    ],
  },
  {
    // Enrolled, but the insurer has not confirmed the rights yet.
    id: 'mem-MDC-2026-00533',
    insurerId: 'ins-mdc',
    insurerName: 'Mutuelle Démo Conakry',
    policyNumber: 'MDC-2026-00533',
    memberNumber: 'MDC-2026-00533',
    validUntil: VALID_UNTIL,
    status: 'en_attente',
    annualCeiling: ANNUAL_CEILING,
    consumed: gnf(0),
    beneficiaries: [
      { id: 'MDC-2026-00533-0', fullName: 'Jean Claude Kolie', relation: 'titulaire', coverageRateBps: bps(8000) },
    ],
  },
];

/** The `lookup` argument `verifyMemberQr` expects, over the current members. */
export function lookupMember(members: readonly InsuredMember[]) {
  return (memberId: string): InsuredMember | undefined => members.find((m) => m.id === memberId);
}

/* ----------------------------------------------------------------- network */

export type NetworkCheck = { ok: true } | { ok: false; message: string };

/** Whether the member's insurer counts this establishment in its network. */
export function networkCheck(
  clinic: Pick<Clinic, 'insurerIds'>,
  member: Pick<InsuredMember, 'insurerId' | 'insurerName'>,
): NetworkCheck {
  if (clinic.insurerIds.includes(member.insurerId)) return { ok: true };
  return {
    ok: false,
    message: `Cet établissement n’est pas dans le réseau de ${member.insurerName}.`,
  };
}

/* ----------------------------------------------------------------- tariffs */

export type Act = { code: string; label: string; tariff: Gnf };

const CLINIC_ACTS: Act[] = [
  { code: 'consult-mg', label: 'Consultation de médecine générale', tariff: gnf(25_000) },
  { code: 'consult-pedia', label: 'Consultation pédiatrique', tariff: gnf(40_000) },
  { code: 'consult-gyneco', label: 'Consultation gynécologique', tariff: gnf(45_000) },
];

const HOSPITAL_ACTS: Act[] = [
  ...CLINIC_ACTS,
  { code: 'echographie', label: 'Échographie', tariff: gnf(60_000) },
];

/** The acts this establishment bills, in whole GNF. */
export function tariffsFor(clinic: Pick<Clinic, 'kind'>): Act[] {
  return clinic.kind === 'hopital' ? HOSPITAL_ACTS : CLINIC_ACTS;
}

/* ---------------------------------------------------------------- vouchers */

/** A voucher plus what its printed summary names, frozen at issue time. */
export type VoucherRecord = {
  voucher: CareVoucher;
  patientName: string;
  relation: Relation;
  insurerName: string;
  establishmentName: string;
};

export type FrontDeskState = {
  members: InsuredMember[];
  /** Newest first. */
  vouchers: VoucherRecord[];
};

export type IssueInput = {
  role: Role;
  clinic: Clinic;
  memberId: string;
  beneficiaryId: string;
  actCode: string;
  now: Date;
  id: string;
};

/**
 * Issues a voucher and returns the next state: the voucher recorded, and the
 * member's consumption increased by the insurer's share, so the next voucher
 * is capped by what is left. Throws `CareVoucherError` (French) on refusal.
 */
export function issueAndRecord(
  state: FrontDeskState,
  input: IssueInput,
): { state: FrontDeskState; record: VoucherRecord } {
  const { role, clinic, memberId, beneficiaryId, actCode, now, id } = input;
  if (!canIssueVoucher(role)) {
    throw new CareVoucherError('Votre compte ne permet pas d’émettre un bon de prise en charge.');
  }
  const member = state.members.find((m) => m.id === memberId);
  if (!member) throw new CareVoucherError('Assuré introuvable.');
  const network = networkCheck(clinic, member);
  if (!network.ok) throw new CareVoucherError(network.message);
  const act = tariffsFor(clinic).find((a) => a.code === actCode);
  if (!act) throw new CareVoucherError('Cet acte ne figure pas au tarif de l’établissement.');

  const voucher = issueVoucher({
    member,
    beneficiaryId,
    establishmentId: clinic.id,
    act: act.label,
    tariff: act.tariff,
    now,
    id,
  });
  const beneficiary = findBeneficiary(member, beneficiaryId)!;
  const record: VoucherRecord = {
    voucher,
    patientName: beneficiary.fullName,
    relation: beneficiary.relation,
    insurerName: member.insurerName,
    establishmentName: clinic.name,
  };

  return {
    record,
    state: {
      members: state.members.map((m) =>
        m.id === member.id ? { ...m, consumed: gnf(m.consumed + voucher.insurerShare) } : m,
      ),
      vouchers: [record, ...state.vouchers],
    },
  };
}

/* -------------------------------------------------------------- formatting */

const RELATION_LABELS: Record<Relation, string> = {
  titulaire: 'Titulaire',
  conjoint: 'Conjoint(e)',
  enfant: 'Enfant',
};

export function relationLabel(relation: Relation): string {
  return RELATION_LABELS[relation];
}

/** 8000 bps → "80 %", with a non-breaking space as French typography wants. */
export function formatRate(rate: Bps): string {
  const percent = (rate * 100) / BPS_DENOMINATOR;
  return `${percent.toLocaleString('fr-FR')} %`;
}

/** Date and time in Conakry (Africa/Conakry, UTC+0, no daylight saving). */
export function formatConakryDateTime(date: Date): string {
  return date
    .toLocaleString('fr-FR', {
      timeZone: 'Africa/Conakry',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    .replace(',', '');
}
