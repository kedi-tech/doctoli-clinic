'use client';

/**
 * Who is signed in.
 *
 * The account is a **doctor**, authenticated by phone and a one-time code —
 * the same credential the patient and pharmacy apps use, so there is one SMS
 * gateway and no password store anywhere on the platform. The clinic is not a
 * separate login and not a choice: it comes attached to the account, and it is
 * what every screen below is scoped to.
 *
 * Practically that means a doctor opens this app and sees their own clinic's
 * queue, signed with their own licence number. There is no establishment
 * password shared around a front desk, and nothing to pick from a list.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { recordSignIn, useIdleSignOut } from '@doctoli/console-session';
import { DEMO_OTP_CODE } from '@doctoli/domain/session-policy';
import { formatPhone, isValidGuineanMobile, normalisePhone } from '@doctoli/domain/session';

import {
  clinicById,
  findAccountById,
  findAccountByPhone,
  isDoctor,
  type Account,
  type Clinic,
  type Doctor,
} from '@/lib/directory';
import { backend, USE_BACKEND } from '@/lib/backend/client';
import type { ServerSession } from '@doctoli/api-client';

const STORAGE_KEY = 'doctoli.clinic.session';

type WireEstablishment = { id: string; name: string; address?: string; kind?: string };

/** The server's session as the console's: the account, its role and its establishment. */
async function toClinicSession(server: ServerSession): Promise<ClinicSession | null> {
  if (!server.establishmentId) return null;
  const establishments = await backend.http
    .get<WireEstablishment[]>('/network/establishments')
    .catch(() => [] as WireEstablishment[]);
  const e = establishments.find((x) => x.id === server.establishmentId);
  const base = {
    id: server.accountId,
    phone: server.phone,
    name: server.fullName ?? '',
    clinicId: server.establishmentId,
  };
  const account: Account =
    server.role === 'accueil'
      ? { ...base, role: 'accueil' }
      : { ...base, role: 'medecin', licence: '', speciality: '' };
  return {
    token: (await backend.http.tokens.load())?.accessToken ?? '',
    account,
    clinic: {
      id: server.establishmentId,
      name: e?.name ?? server.establishmentId,
      addressDescription: e?.address ?? '',
      kind: e?.kind === 'hopital' ? 'hopital' : 'clinique',
      // The network check is the server's (verify-qr); nothing to hold here.
      insurerIds: [],
    },
  };
}

export type ClinicSession = {
  token: string;
  /** A doctor ('medecin') or the front desk ('accueil'). */
  account: Account;
  /** Resolved from the doctor's account, never chosen in the UI. */
  clinic: Clinic;
};

/**
 * `loading` is its own state rather than `session === null`, because the two
 * mean different things to the UI: one shows the splash, the other shows the
 * sign-in screen. Collapsing them is how a returning user gets a login form
 * flashed at them on every reload.
 */
type Status = 'loading' | 'signed-out' | 'signed-in';

/** Why the last sign-out happened; the sign-in screen explains an idle one. */
export type SignOutReason = 'idle' | 'manual' | null;

type SessionValue = {
  status: Status;
  signOutReason: SignOutReason;
  session: ClinicSession | null;
  signIn: (session: ClinicSession) => void;
  signOut: () => void;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [session, setSession] = useState<ClinicSession | null>(null);
  const [signOutReason, setSignOutReason] = useState<SignOutReason>(null);

  // Read after mount, never during render: the server has no localStorage, and
  // a value that appears between the two passes is a hydration mismatch.
  useEffect(() => {
    if (USE_BACKEND) {
      // The refresh token in sessionStorage is the session; the server says who it is.
      let cancelled = false;
      void backend.restore().then(async (server) => {
        const restored = server ? await toClinicSession(server) : null;
        if (cancelled) return;
        setSession(restored);
        setStatus(restored ? 'signed-in' : 'signed-out');
      });
      return () => {
        cancelled = true;
      };
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        // Only the doctor's id is persisted; the account and its clinic are
        // re-resolved from the directory on every launch. A doctor who has
        // moved clinics — or been struck off — must not carry yesterday's
        // clinic around in a stale copy of their own record.
        const { doctorId } = JSON.parse(raw) as { doctorId?: string };
        const account = doctorId ? findAccountById(doctorId) : undefined;
        const clinic = account ? clinicById(account.clinicId) : undefined;

        if (account && clinic) {
          // eslint-disable-next-line react-hooks/set-state-in-effect -- restore from storage after hydration
          setSession({ token: `tok-${account.id}`, account, clinic });
          setStatus('signed-in');
          return;
        }
      }
    } catch {
      // A console with storage disabled still works for this shift; it just
      // signs out when the tab closes.
    }
    setStatus('signed-out');
  }, []);

  const signIn = useCallback((next: ClinicSession) => {
    // A fresh sign-in is activity: the idle clock starts now, not from a stale stored time.
    recordSignIn('clinic');
    setSession(next);
    setSignOutReason(null);
    setStatus('signed-in');
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ doctorId: next.account.id }));
    } catch {
      /* see above */
    }
  }, []);

  const endSession = useCallback((reason: Exclude<SignOutReason, null>) => {
    setSession(null);
    setSignOutReason(reason);
    setStatus('signed-out');
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* see above */
    }
  }, []);

  const signOut = useCallback(() => {
    if (USE_BACKEND) void backend.signOut();
    endSession('manual');
  }, [endSession]);
  const signOutIdle = useCallback(() => {
    if (USE_BACKEND) void backend.signOut();
    endSession('idle');
  }, [endSession]);
  // The server ended the session (15-minute idle, revoked refresh token).
  useEffect(() => (USE_BACKEND ? backend.onSessionLost(() => endSession('idle')) : undefined), [endSession]);
  useIdleSignOut('clinic', signOutIdle, { enabled: status === 'signed-in' });

  const value = useMemo(
    () => ({ status, session, signOutReason, signIn, signOut }),
    [status, session, signOutReason, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside a SessionProvider');
  return value;
}

/**
 * The signed-in doctor and their clinic, for code below the auth gate that can
 * rely on there being one. Throws rather than returning a placeholder: a
 * prescription signed "Utilisateur" is worse than a crash.
 */
export function useDoctor(): { doctor: Doctor; clinic: Clinic } {
  const { session } = useSession();
  if (!session) throw new Error('useDoctor used outside an authenticated tree');
  if (!isDoctor(session.account)) throw new Error('useDoctor used by a non-doctor account');
  return { doctor: session.account, clinic: session.clinic };
}

/** The signed-in account, whatever its role, and its establishment. */
export function useAccount(): { account: Account; clinic: Clinic } {
  const { session } = useSession();
  if (!session) throw new Error('useAccount used outside an authenticated tree');
  return { account: session.account, clinic: session.clinic };
}

/* --------------------------------------------------------------- mock auth */

export type OtpChallenge = { challengeId: string; canResendAt: Date };

export { formatPhone, isValidGuineanMobile, normalisePhone };


export async function requestOtp(phone: string): Promise<OtpChallenge> {
  if (USE_BACKEND) {
    await backend.requestOtp(normalisePhone(phone));
    return { challengeId: normalisePhone(phone), canResendAt: new Date(Date.now() + 60_000) };
  }
  await new Promise((resolve) => setTimeout(resolve, 400));
  return {
    challengeId: `ch-${normalisePhone(phone)}-${Date.now()}`,
    canResendAt: new Date(Date.now() + 30_000),
  };
}

export type SignInResult =
  | { ok: true; session: ClinicSession }
  | { ok: false; reason: 'invalid_code' | 'unknown_account'; message?: string };

/**
 * Verifies the code and resolves the account in one step, because they fail
 * for different reasons that the user must be told apart: a mistyped code is
 * something they can fix, an unregistered number is not.
 */
export async function verifyOtp(phone: string, code: string): Promise<SignInResult> {
  if (USE_BACKEND) {
    const result = await backend.verifyOtp(normalisePhone(phone), code);
    if (!result.ok) {
      return {
        ok: false,
        reason: result.reason === 'unknown_account' ? 'unknown_account' : 'invalid_code',
        message: result.message,
      };
    }
    const session = await toClinicSession(result.session);
    return session ? { ok: true, session } : { ok: false, reason: 'unknown_account' };
  }
  await new Promise((resolve) => setTimeout(resolve, 400));
  if (code !== DEMO_OTP_CODE) return { ok: false, reason: 'invalid_code' };

  const account = findAccountByPhone(normalisePhone(phone));
  const clinic = account ? clinicById(account.clinicId) : undefined;
  if (!account || !clinic) return { ok: false, reason: 'unknown_account' };

  return { ok: true, session: { token: `tok-${account.id}-${Date.now()}`, account, clinic } };
}
