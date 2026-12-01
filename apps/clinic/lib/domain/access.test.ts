import { describe, expect, it } from 'vitest';

import { canAccess, canIssueVoucher, homeFor } from '@/lib/domain/access';

describe('canAccess', () => {
  it('lets the front desk reach only the reception screen', () => {
    expect(canAccess('accueil', '/accueil')).toBe(true);
    expect(canAccess('accueil', '/accueil/')).toBe(true);
    for (const path of ['/', '/consultations/cons-1041', '/ordonnances', '/attestations']) {
      expect(canAccess('accueil', path)).toBe(false);
    }
  });

  it('does not mistake a look-alike prefix for the reception screen', () => {
    expect(canAccess('accueil', '/accueillir')).toBe(false);
  });

  it('lets a doctor reach every screen of the console', () => {
    for (const path of ['/', '/accueil', '/consultations/cons-1041', '/ordonnances', '/attestations']) {
      expect(canAccess('medecin', path)).toBe(true);
    }
  });

  it('sends each role to a screen it may open', () => {
    expect(homeFor('accueil')).toBe('/accueil');
    expect(canAccess('accueil', homeFor('accueil'))).toBe(true);
    expect(canAccess('medecin', homeFor('medecin'))).toBe(true);
  });

  it('lets both roles issue a care voucher', () => {
    expect(canIssueVoucher('accueil')).toBe(true);
    expect(canIssueVoucher('medecin')).toBe(true);
  });
});
