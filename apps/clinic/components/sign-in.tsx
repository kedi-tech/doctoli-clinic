'use client';

import { Stethoscope } from 'lucide-react';

import { OtpSignIn, SessionGate } from '@doctoli/console-ui/otp-sign-in';
import { idleSignOutNotice } from '@doctoli/console-session';
import { BrandSplash } from '@/components/brand-splash';
import { USE_BACKEND } from '@/lib/backend/client';
import { requestOtp, useSession, verifyOtp } from '@/lib/session';

/** A doctor signs in with their own number and lands in their own clinic. */
export function SignIn() {
  const { signIn, signOutReason } = useSession();
  return (
    <OtpSignIn
      icon={<Stethoscope className="size-7" />}
      cardShadowClassName="shadow-[0_4px_24px_-8px_rgb(0_65_200_/_0.12)]"
      title="Connexion praticien"
      intro="Entrez votre numéro personnel. Vous arriverez directement sur le tableau de bord de votre clinique."
      openLabel="Ouvrir mon tableau de bord"
      unknownAccountMessage="Aucun praticien n’est enregistré avec ce numéro. Contactez l’administrateur de votre clinique."
      notice={signOutReason === 'idle' ? idleSignOutNotice('clinic') : null}
      demoNumbers={
        USE_BACKEND
          ? undefined
          : 'Numéros enregistrés : 622 11 00 44 (Ambroise Paré), 628 77 44 11 (Ambroise Paré), 664 22 00 99 (Pasteur).'
      }
      requestOtp={requestOtp}
      verifyOtp={verifyOtp}
      onSignedIn={signIn}
    />
  );
}

/** Splash, sign-in or console; the console never renders without a doctor (`useDoctor()`). */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  return (
    <SessionGate status={status} splash={<BrandSplash />} signIn={<SignIn />}>
      {children}
    </SessionGate>
  );
}
