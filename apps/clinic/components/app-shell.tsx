'use client';

import { FileText, Inbox, LogOut, MapPin, ScanQrCode, ShieldCheck, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { Avatar, AvatarFallback } from '@doctoli/console-ui/avatar';
import { Button } from '@doctoli/console-ui/button';
import { isOpen } from '@doctoli/domain/clinic-consultation';
import { AttestationStatus } from '@doctoli/domain/prescription';
import { kindLabel } from '@/lib/directory';
import { canAccess, homeFor, roleLabel } from '@/lib/domain/access';
import { useSession } from '@/lib/session';
import { useStore } from '@/lib/store';
import { cn } from '@doctoli/console-ui/utils';

/**
 * The console frame: a fixed 240px rail on the left, a docked header, content
 * on the right — the structure the design system specifies for this product.
 *
 * The counts in the rail are the point of it — a clinic runs this on a second
 * monitor all day, and what it needs to broadcast across a room is "there are
 * four people waiting", not which page is open.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { consultations, attestations, prescriptions } = useStore();
  const { session, signOut } = useSession();
  const account = session?.account;
  const clinic = session?.clinic;
  const role = account?.role ?? 'accueil';
  const allowed = canAccess(role, pathname);

  // A screen this role may not open is never rendered, not merely hidden: the
  // front desk typing /ordonnances lands back on /accueil with nothing shown
  // in between.
  useEffect(() => {
    if (!allowed) router.replace(homeFor(role));
  }, [allowed, role, router]);

  const waiting = consultations.filter((c) => isOpen(c.status)).length;
  const pendingAttestations = attestations.filter(
    (a) => a.status === AttestationStatus.EN_ATTENTE,
  ).length;

  const items = [
    { href: '/accueil', label: 'Accueil', icon: ScanQrCode, count: 0 },
    { href: '/', label: 'Consultations', icon: Inbox, count: waiting },
    { href: '/ordonnances', label: 'Ordonnances', icon: FileText, count: prescriptions.length },
    {
      href: '/attestations',
      label: 'Attestations',
      icon: ShieldCheck,
      count: pendingAttestations,
    },
  ].filter((item) => canAccess(role, item.href));

  return (
    <div className="flex min-h-screen">
      <aside className="bg-card border-border p-gutter gap-stack-md fixed inset-y-0 left-0 z-50 hidden w-[240px] shrink-0 flex-col border-r md:flex print:hidden">
        {/* The clinic is named at the top rather than only next to the avatar:
            it is the scope of everything below, not a detail of the account. */}
        <div className="mb-stack-sm flex items-center gap-3 px-3 py-4">
          <div className="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
            <Stethoscope className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-headline-md text-primary leading-none font-bold">DÔCTÔLI</p>
            <p className="text-label-xs text-muted-foreground mt-1 truncate">Clinic Console</p>
          </div>
        </div>

        <nav className="flex flex-col gap-1">
          {items.map((item) => {
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'text-label-md flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors duration-200',
                  active
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'text-muted-foreground hover:bg-surface-container-high hover:text-foreground',
                )}
              >
                <item.icon className="size-[18px] shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.count > 0 && (
                  <span
                    className={cn(
                      'tabular text-label-xs flex h-5 min-w-5 items-center justify-center rounded-full px-1.5',
                      active
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-surface-container-high text-on-surface-variant',
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-border mt-auto flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              <AvatarFallback className="bg-primary-fixed text-on-primary-fixed text-label-md font-bold">
                {initials(account?.name ?? '')}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-body-sm truncate font-semibold">{account?.name}</p>
              <p className="text-label-xs text-muted-foreground truncate font-normal">
                {account?.role === 'medecin'
                  ? `${account.speciality} · ${account.licence}`
                  : roleLabel(role)}
              </p>
            </div>
          </div>
          {/* A front-desk machine is shared, so signing out has to be reachable
              in one click — not buried in a settings page nobody opens. */}
          <Button variant="ghost" size="sm" className="justify-start" onClick={signOut}>
            <LogOut className="size-4" />
            Quitter la session
          </Button>
        </div>
      </aside>

      {/* The same navigation as a bar, for a clinician on a laptop in a
          consultation room rather than at the front desk. */}
      <nav className="bg-card border-border fixed inset-x-0 bottom-0 z-20 flex border-t md:hidden print:hidden">
        {items.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'text-label-xs relative flex flex-1 flex-col items-center gap-1 py-2.5',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <span className="relative">
                <item.icon className="size-5" />
                {item.count > 0 && (
                  <span className="bg-primary border-card absolute -top-1 -right-1.5 size-2.5 rounded-full border-2" />
                )}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col md:ml-[240px] print:ml-0">
        {/* Docked header. It carries the scope — which clinic these lists are
            filtered to — because every page below inherits it and no page
            repeats it. */}
        <header className="bg-surface/85 border-border px-container-margin sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b backdrop-blur-md print:hidden">
          <p className="text-body-md text-muted-foreground flex min-w-0 items-center gap-2">
            <MapPin className="size-4 shrink-0" />
            <span className="truncate">{clinic?.name}</span>
            {clinic && (
              <span className="text-label-xs bg-surface-container-high text-on-surface-variant hidden shrink-0 rounded-full px-2 py-0.5 sm:inline">
                {kindLabel(clinic.kind)}
              </span>
            )}
          </p>
          <div className="gap-stack-md flex items-center">
            {pendingAttestations > 0 && (
              <Link
                href="/attestations"
                className="bg-warning-container text-on-warning-container text-label-md hover:bg-warning-container/70 hidden items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors sm:flex"
              >
                <ShieldCheck className="size-3.5" />
                {pendingAttestations} attestation{pendingAttestations > 1 ? 's' : ''} à traiter
              </Link>
            )}
            <div className="bg-border hidden h-8 w-px md:block" />
            <Avatar className="size-9">
              <AvatarFallback className="bg-primary-fixed text-on-primary-fixed text-label-md font-bold">
                {initials(account?.name ?? '')}
              </AvatarFallback>
            </Avatar>
            <Button
              variant="ghost"
              size="icon"
              onClick={signOut}
              aria-label="Quitter la session"
              className="md:hidden"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>

        <main className="min-w-0 flex-1 pb-16 md:pb-0">{allowed ? children : null}</main>
      </div>
    </div>
  );
}

/**
 * "Dr. Aminata Camara" -> "AC". Falls back to the first two letters for a
 * single word, so a locum entered under one name still gets a sensible avatar
 * rather than a blank circle.
 */
function initials(name: string): string {
  const parts = name
    .replace(/^Dr\.?\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
