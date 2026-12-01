import { describe, expect, it } from 'vitest';

import { remainingCeiling } from '@doctoli/domain/coverage';
import { encodeMemberQr, verifyMemberQr } from '@doctoli/domain/member-qr';
import { bps, gnf } from '@doctoli/domain/money';

import { clinicById } from '@/lib/directory';
import {
  formatConakryDateTime,
  formatRate,
  issueAndRecord,
  lookupMember,
  networkCheck,
  SEED_MEMBERS,
  tariffsFor,
  type FrontDeskState,
} from '@/lib/domain/front-desk';

const NOW = Date.UTC(2026, 10, 24, 9, 30);
const ambroise = clinicById('cl-ambroise')!;
const pasteur = clinicById('cl-pasteur')!;
const donka = clinicById('hp-donka')!;

function memberByNumber(memberNumber: string) {
  return SEED_MEMBERS.find((m) => m.memberNumber === memberNumber)!;
}

function freshState(): FrontDeskState {
  return { members: SEED_MEMBERS.map((m) => ({ ...m })), vouchers: [] };
}

describe('member lookup', () => {
  it('verifies the QR the patient app shows, built with its id scheme', () => {
    // apps/patient/src/api/mock/member.ts: member `mem-<number>`, titulaire `<number>-0`.
    const raw = encodeMemberQr({
      memberId: 'mem-MDC-2026-00417',
      beneficiaryId: 'MDC-2026-00417-0',
      issuedAt: NOW - 30_000,
      nonce: 'a1b2c3',
    });
    const result = verifyMemberQr(raw, NOW, lookupMember(SEED_MEMBERS));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.member.insurerId).toBe('ins-mdc');
      expect(result.member.insurerName).toBe('Mutuelle Démo Conakry');
      expect(result.beneficiary.fullName).toBe('Diaby Ibrahim');
      expect(result.beneficiary.relation).toBe('titulaire');
    }
  });

  it('knows Diaby Ibrahim’s spouse and child by the patient app’s ids', () => {
    const lookup = lookupMember(SEED_MEMBERS);
    for (const [suffix, name] of [['1', 'Mamadou Saliou Diallo'], ['2', 'Aliou Diallo']] as const) {
      const raw = encodeMemberQr({
        memberId: 'mem-MDC-2026-00417',
        beneficiaryId: `MDC-2026-00417-${suffix}`,
        issuedAt: NOW,
        nonce: 'n',
      });
      const result = verifyMemberQr(raw, NOW, lookup);
      expect(result.ok && result.beneficiary.fullName).toBe(name);
    }
  });

  it('refuses a QR older than 120 s', () => {
    const raw = encodeMemberQr({
      memberId: 'mem-MDC-2026-00417',
      beneficiaryId: 'MDC-2026-00417-0',
      issuedAt: NOW - 120_000,
      nonce: 'old',
    });
    expect(verifyMemberQr(raw, NOW, lookupMember(SEED_MEMBERS))).toEqual({ ok: false, reason: 'expired' });
  });

  it('reports a member whose rights are still pending as inactive', () => {
    const kolie = SEED_MEMBERS.find((m) => m.beneficiaries[0].fullName === 'Jean Claude Kolie')!;
    expect(kolie.status).toBe('en_attente');
    const raw = encodeMemberQr({
      memberId: kolie.id,
      beneficiaryId: kolie.beneficiaries[0].id,
      issuedAt: NOW,
      nonce: 'k',
    });
    expect(verifyMemberQr(raw, NOW, lookupMember(SEED_MEMBERS))).toEqual({
      ok: false,
      reason: 'rights_inactive',
    });
  });

  it('holds Sekou Keita at Assurance Démo Kaloum, 70 %, verified', () => {
    const keita = memberByNumber('ADK-2026-00128');
    expect(keita.id).toBe('mem-ADK-2026-00128');
    expect(keita.insurerId).toBe('ins-adk');
    expect(keita.status).toBe('verifie');
    expect(keita.beneficiaries[0]).toMatchObject({ id: 'ADK-2026-00128-0', fullName: 'Sekou Keita', coverageRateBps: 7000 });
  });
});

describe('networkCheck', () => {
  const keita = memberByNumber('ADK-2026-00128');
  const diaby = memberByNumber('MDC-2026-00417');

  it('accepts a member whose insurer lists this establishment', () => {
    expect(networkCheck(ambroise, keita)).toEqual({ ok: true });
    expect(networkCheck(pasteur, diaby)).toEqual({ ok: true });
    expect(networkCheck(donka, keita)).toEqual({ ok: true });
  });

  it('refuses, in French, a member whose insurer does not', () => {
    expect(networkCheck(pasteur, keita)).toEqual({
      ok: false,
      message: 'Cet établissement n’est pas dans le réseau de Assurance Démo Kaloum.',
    });
  });
});

describe('tariffsFor', () => {
  it('gives clinics the three consultations and the hospital an ultrasound on top', () => {
    expect(tariffsFor(ambroise).map((a) => [a.label, a.tariff])).toEqual([
      ['Consultation de médecine générale', 25_000],
      ['Consultation pédiatrique', 40_000],
      ['Consultation gynécologique', 45_000],
    ]);
    expect(tariffsFor(donka).map((a) => [a.label, a.tariff])).toContainEqual(['Échographie', 60_000]);
    expect(tariffsFor(donka)).toHaveLength(4);
  });
});

describe('issueAndRecord', () => {
  const diaby = memberByNumber('MDC-2026-00417');
  const generalist = tariffsFor(ambroise)[0];

  it('records the voucher and consumes the insurer’s share of the ceiling', () => {
    const { state, record } = issueAndRecord(freshState(), {
      role: 'accueil',
      clinic: ambroise,
      memberId: diaby.id,
      beneficiaryId: 'MDC-2026-00417-0',
      actCode: generalist.code,
      now: new Date(NOW),
      id: 'BON-0001',
    });
    expect(record.voucher).toMatchObject({
      id: 'BON-0001',
      establishmentId: 'cl-ambroise',
      act: 'Consultation de médecine générale',
      tariff: 25_000,
      insurerShare: 20_000,
      patientShare: 5_000,
      status: 'emis',
    });
    expect(record.patientName).toBe('Diaby Ibrahim');
    expect(state.vouchers).toEqual([record]);
    const updated = state.members.find((m) => m.id === diaby.id)!;
    expect(updated.consumed).toBe(20_000);
    expect(remainingCeiling(updated)).toBe(1_980_000);
  });

  it('caps a second voucher by the ceiling the first one reduced', () => {
    const start = freshState();
    start.members = start.members.map((m) => (m.id === diaby.id ? { ...m, consumed: gnf(1_970_000) } : m));
    const first = issueAndRecord(start, {
      role: 'medecin',
      clinic: ambroise,
      memberId: diaby.id,
      beneficiaryId: 'MDC-2026-00417-0',
      actCode: generalist.code,
      now: new Date(NOW),
      id: 'BON-0002',
    });
    // 30 000 left: the first takes its full 20 000.
    expect(first.record.voucher.insurerShare).toBe(20_000);

    const second = issueAndRecord(first.state, {
      role: 'medecin',
      clinic: ambroise,
      memberId: diaby.id,
      beneficiaryId: 'MDC-2026-00417-0',
      actCode: generalist.code,
      now: new Date(NOW),
      id: 'BON-0003',
    });
    // Only 10 000 left: the insurer pays that and the patient the rest.
    expect(second.record.voucher.insurerShare).toBe(10_000);
    expect(second.record.voucher.patientShare).toBe(15_000);
    expect(remainingCeiling(second.state.members.find((m) => m.id === diaby.id)!)).toBe(0);
    expect(second.state.vouchers.map((r) => r.voucher.id)).toEqual(['BON-0003', 'BON-0002']);
  });

  it('refuses a member outside this establishment’s network', () => {
    const keita = memberByNumber('ADK-2026-00128');
    expect(() =>
      issueAndRecord(freshState(), {
        role: 'accueil',
        clinic: pasteur,
        memberId: keita.id,
        beneficiaryId: keita.beneficiaries[0].id,
        actCode: tariffsFor(pasteur)[0].code,
        now: new Date(NOW),
        id: 'BON-0004',
      }),
    ).toThrow('Cet établissement n’est pas dans le réseau de Assurance Démo Kaloum.');
  });

  it('refuses an act that is not on this establishment’s tariff', () => {
    expect(() =>
      issueAndRecord(freshState(), {
        role: 'accueil',
        clinic: ambroise,
        memberId: diaby.id,
        beneficiaryId: 'MDC-2026-00417-0',
        actCode: 'echographie',
        now: new Date(NOW),
        id: 'BON-0005',
      }),
    ).toThrow();
  });
});

describe('formatting', () => {
  it('writes rates the French way', () => {
    expect(formatRate(bps(8000))).toBe('80 %'); // non-breaking space
    expect(formatRate(bps(7050))).toBe('70,5 %');
  });

  it('dates the voucher in Conakry time (UTC+0)', () => {
    expect(formatConakryDateTime(new Date(Date.UTC(2026, 10, 24, 23, 45)))).toBe('24/11/2026 23:45');
  });
});
