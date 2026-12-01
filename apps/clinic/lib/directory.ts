/**
 * Who may sign in, and which clinic each of them belongs to.
 *
 * The account is the **doctor**, not the establishment. A doctor signs in with
 * their own number and lands in their own clinic's dashboard — they never
 * choose which clinic they are looking at, because that is not a preference,
 * it is a property of their account. A doctor at Ambroise Paré cannot reach
 * Pasteur's queue by any route this app offers.
 *
 * The front desk signs in the same way, with a role of 'accueil' instead of
 * 'medecin'; `canAccess` in lib/domain/access decides what each role may open.
 *
 * Stands in for the practitioner registry the real API will own. The clinic
 * ids match the ones the patient app offers when a patient picks who to
 * consult, so a request raised there arrives in exactly one dashboard here.
 */

export type EstablishmentKind = 'clinique' | 'hopital';

export type Clinic = {
  id: string;
  name: string;
  addressDescription: string;
  kind: EstablishmentKind;
  /**
   * Insurers whose network includes this establishment. A care voucher is only
   * issued for a member of one of them.
   */
  insurerIds: string[];
};

type AccountBase = {
  id: string;
  /** The credential: possession of this SIM is what proves identity. */
  phone: string;
  name: string;
  /** The one clinic this account works for. */
  clinicId: string;
};

export type Doctor = AccountBase & {
  role: 'medecin';
  /** Ordre des médecins registration; what signs every prescription. */
  licence: string;
  speciality: string;
};

/** The front desk: checks rights and issues vouchers, never reads clinical records. */
export type Receptionist = AccountBase & { role: 'accueil' };

export type Account = Doctor | Receptionist;

export function isDoctor(account: Account): account is Doctor {
  return account.role === 'medecin';
}

export function kindLabel(kind: EstablishmentKind): string {
  return kind === 'hopital' ? 'Hôpital' : 'Clinique';
}

export const CLINICS: Clinic[] = [
  {
    id: 'cl-ambroise',
    name: 'Clinique Ambroise Paré',
    addressDescription: 'Camayenne, Dixinn — Conakry',
    kind: 'clinique',
    insurerIds: ['ins-mdc', 'ins-adk'],
  },
  {
    id: 'cl-pasteur',
    name: 'Polyclinique Pasteur',
    addressDescription: 'Almamya, Kaloum — Conakry',
    kind: 'clinique',
    insurerIds: ['ins-mdc'],
  },
  {
    id: 'cl-donka',
    name: 'CHU Donka — Consultations externes',
    addressDescription: 'Donka, Dixinn — Conakry',
    kind: 'clinique',
    insurerIds: ['ins-mdc'],
  },
  {
    id: 'hp-donka',
    name: 'Hôpital Démo de Donka',
    addressDescription: 'Donka, Dixinn — Conakry',
    kind: 'hopital',
    insurerIds: ['ins-mdc', 'ins-adk'],
  },
];

export const ACCOUNTS: Account[] = [
  {
    id: 'doc-camara',
    role: 'medecin',
    phone: '622110044',
    name: 'Dr. Aminata Camara',
    licence: 'GN-MED-4471',
    speciality: 'Médecine générale',
    clinicId: 'cl-ambroise',
  },
  {
    id: 'doc-bah',
    role: 'medecin',
    phone: '628774411',
    name: 'Dr. Mamadou Bah',
    licence: 'GN-MED-3928',
    speciality: 'Pédiatrie',
    clinicId: 'cl-ambroise',
  },
  {
    id: 'doc-sylla',
    role: 'medecin',
    phone: '664220099',
    name: 'Dr. Fatoumata Sylla',
    licence: 'GN-MED-5510',
    speciality: 'Médecine interne',
    clinicId: 'cl-pasteur',
  },
  {
    id: 'doc-diallo',
    role: 'medecin',
    phone: '628990011',
    name: 'Dr. Mamadou Saliou Diallo',
    licence: 'GN-MED-6032',
    speciality: 'Médecine générale',
    clinicId: 'hp-donka',
  },
  {
    // The front desk at Ambroise Paré, alongside Dr. Camara.
    id: 'acc-djiguinee',
    role: 'accueil',
    phone: '622330044',
    name: 'Ansoumane Djiguinee',
    clinicId: 'cl-ambroise',
  },
];

export const DOCTORS: Doctor[] = ACCOUNTS.filter(isDoctor);

export function clinicById(id: string): Clinic | undefined {
  return CLINICS.find((clinic) => clinic.id === id);
}

/**
 * Resolves a number to an account. Returns undefined for a number nobody has
 * registered — the app says so plainly rather than inventing an account, since
 * adding a practitioner is an administrative act with a licence to check, not
 * something a login form should do.
 */
export function findAccountByPhone(phone: string): Account | undefined {
  return ACCOUNTS.find((account) => account.phone === phone);
}

export function findAccountById(id: string): Account | undefined {
  return ACCOUNTS.find((account) => account.id === id);
}

export function findDoctorByPhone(phone: string): Doctor | undefined {
  return DOCTORS.find((doctor) => doctor.phone === phone);
}
