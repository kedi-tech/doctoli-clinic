import type { Metadata } from 'next';
import { Geist_Mono, Inter } from 'next/font/google';

import { AppShell } from '@/components/app-shell';
import { AuthGate } from '@/components/sign-in';
import { Toaster } from '@doctoli/console-ui/sonner';
import { SessionProvider } from '@/lib/session';
import { StoreProvider } from '@/lib/store';

import './globals.css';

/* Inter, per the design system: chosen for legibility in dense data and in
   forms, which is most of this console. */
const inter = Inter({ variable: '--font-inter', subsets: ['latin', 'latin-ext'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'DÔCTÔLI — Espace clinique',
  description:
    'Téléconsultations, ordonnances et attestations pour les cliniques partenaires DÔCTÔLI.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="fr" className={`${inter.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="bg-background min-h-full">
        {/* The store mounts inside the gate, not outside it: nothing about a
            patient should be fetched, held or rendered before there is a
            clinician to be accountable for looking at it. */}
        <SessionProvider>
          <AuthGate>
            <StoreProvider>
              <AppShell>{children}</AppShell>
            </StoreProvider>
          </AuthGate>
          <Toaster />
        </SessionProvider>
      </body>
    </html>
  );
}
