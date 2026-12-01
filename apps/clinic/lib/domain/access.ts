/**
 * Who may open which screen of the console.
 *
 * Two roles share this app. A doctor ('medecin') sees everything their clinic
 * holds. The front desk ('accueil') checks insured patients' rights and issues
 * care vouchers, and nothing else: no consultation, no diagnosis, no
 * prescription is ever rendered for them, because a receptionist has no
 * clinical reason to read one.
 *
 * Pure, so the rule is tested once here and every screen reuses it.
 */

export type Role = 'medecin' | 'accueil';

const ALLOWED: Record<Role, readonly string[]> = {
  medecin: ['/', '/accueil', '/consultations', '/ordonnances', '/attestations'],
  accueil: ['/accueil'],
};

const HOME: Record<Role, string> = {
  medecin: '/',
  accueil: '/accueil',
};

function normalise(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/**
 * Whether `role` may open `pathname`. '/' matches only the dashboard itself;
 * any other entry matches itself and what lies below it, on a segment
 * boundary, so '/accueillir' is not '/accueil'.
 */
export function canAccess(role: Role, pathname: string): boolean {
  const path = normalise(pathname);
  return ALLOWED[role].some((root) =>
    root === '/' ? path === '/' : path === root || path.startsWith(`${root}/`),
  );
}

/** Where a role lands, and where it is sent back to from a screen it may not open. */
export function homeFor(role: Role): string {
  return HOME[role];
}

/** Both roles can issue a voucher: the front desk at reception, a doctor in the room. */
export function canIssueVoucher(role: Role): boolean {
  return role === 'accueil' || role === 'medecin';
}

export function roleLabel(role: Role): string {
  return role === 'accueil' ? 'Accueil' : 'Médecin';
}
