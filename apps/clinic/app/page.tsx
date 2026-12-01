'use client';

import { AlertTriangle, ArrowRight, Clock, FileText, Inbox, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { RelativeTime } from '@doctoli/console-ui/relative-time';
import { StatCard } from '@doctoli/console-ui/stat-card';
import { ConsultationStatusBadge } from '@/components/status-badge';
import { Badge } from '@doctoli/console-ui/badge';
import { Card, CardContent } from '@doctoli/console-ui/card';
import { Input } from '@doctoli/console-ui/input';
import { Tabs, TabsList, TabsTrigger } from '@doctoli/console-ui/tabs';
import { AttestationStatus } from '@doctoli/domain/prescription';
import {
  ConsultationStatus,
  detectRedFlags,
  isOpen,
  requiresInPersonCare,
  severityLabel,
  type ConsultationRequest,
} from '@doctoli/domain/clinic-consultation';
import { useSession } from '@/lib/session';
import { useStore } from '@/lib/store';
import { cn } from '@doctoli/console-ui/utils';

type Filter = 'ouvertes' | 'urgentes' | 'traitees' | 'toutes';

export default function ConsultationsPage() {
  const { consultations, prescriptions, attestations } = useStore();
  const { session } = useSession();
  const [filter, setFilter] = useState<Filter>('ouvertes');
  const [query, setQuery] = useState('');

  const open = useMemo(() => consultations.filter((c) => isOpen(c.status)), [consultations]);
  const urgent = useMemo(() => open.filter((c) => requiresInPersonCare(c)), [open]);
  const pendingAttestations = attestations.filter(
    (a) => a.status === AttestationStatus.EN_ATTENTE,
  ).length;

  const visible = useMemo(() => {
    const byFilter = consultations.filter((c) => {
      if (filter === 'ouvertes') return isOpen(c.status);
      if (filter === 'urgentes') return isOpen(c.status) && requiresInPersonCare(c);
      if (filter === 'traitees') return !isOpen(c.status);
      return true;
    });
    const needle = query.trim().toLowerCase();
    if (!needle) return byFilter;
    return byFilter.filter(
      (c) =>
        c.patient.fullName.toLowerCase().includes(needle) ||
        c.description.toLowerCase().includes(needle),
    );
  }, [consultations, filter, query]);

  return (
    <div className="p-container-margin gap-stack-lg mx-auto flex w-full max-w-[1440px] flex-col">
      <header className="flex flex-col gap-1">
        <h1 className="text-display-lg text-on-surface">
          Bonjour, {session?.account.name.replace(/^Dr\.?\s*/i, 'Dr. ')}
        </h1>
        <p className="text-body-md text-muted-foreground">
          Les patients décrivent ce qu’ils ressentent sans se déplacer. Vous répondez, et si
          nécessaire vous délivrez une ordonnance qu’ils envoient à une pharmacie en un geste.
        </p>
      </header>

      {/* The four numbers a clinic wants readable from across a room. */}
      <div className="gap-gutter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Demandes en attente" value={open.length} icon={Inbox} />
        <StatCard
          label="À orienter en priorité"
          value={urgent.length}
          icon={AlertTriangle}
          tone={urgent.length > 0 ? 'alert' : 'neutral'}
          hint={urgent.length > 0 ? 'Signes non évaluables à distance' : undefined}
        />
        <StatCard label="Ordonnances émises" value={prescriptions.length} icon={FileText} />
        <StatCard label="Attestations à traiter" value={pendingAttestations} icon={ShieldCheck} />
      </div>

      {/* Triage first. If something in the queue should not be answered by
          message, that is the first thing on the page, above the list. */}
      {urgent.length > 0 && (
        <section className="border-error-container bg-error-container/35 gap-stack-md flex flex-col rounded-lg border p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-title-md text-on-error-container flex items-center gap-2">
              <AlertTriangle className="size-4" />
              {urgent.length} demande{urgent.length > 1 ? 's' : ''} à orienter en priorité
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              Ces descriptions contiennent des signes qui ne peuvent pas être évalués à distance.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {urgent.map((c) => (
              <Link
                key={c.id}
                href={`/consultations/${c.id}`}
                className="bg-card border-border hover:border-destructive flex items-center justify-between gap-3 rounded-md border p-3 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-body-sm truncate font-semibold">{c.patient.fullName}</p>
                  <p className="text-label-md text-muted-foreground truncate">
                    {detectRedFlags(c.description)
                      .map((f) => f.label)
                      .join(' · ') || 'Fièvre élevée prolongée'}
                  </p>
                </div>
                <ArrowRight className="text-destructive size-4 shrink-0" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="gap-stack-md flex flex-col sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-headline-md text-on-surface">File d’attente</h2>
          <p className="text-body-sm text-muted-foreground">
            Gérez et priorisez les patients en attente.
          </p>
        </div>
        <div className="gap-stack-sm flex flex-col sm:flex-row sm:items-center">
          <Input
            placeholder="Rechercher un patient ou un symptôme…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="sm:w-64"
          />
          <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
            <TabsList>
              <TabsTrigger value="ouvertes">En attente</TabsTrigger>
              <TabsTrigger value="urgentes">Urgentes</TabsTrigger>
              <TabsTrigger value="traitees">Traitées</TabsTrigger>
              <TabsTrigger value="toutes">Toutes</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      <div className="gap-gutter grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((consultation) => (
          <ConsultationCard key={consultation.id} consultation={consultation} />
        ))}

        {visible.length === 0 && (
          <Card className="md:col-span-2 xl:col-span-3">
            <CardContent className="text-muted-foreground text-body-md py-12 text-center">
              Aucune consultation dans cette vue.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

/**
 * One queue card. The urgent variant carries a 4px accent down its left edge —
 * the design system's way of marking a row without recolouring it, so the card
 * still reads as a card and the flag is visible in peripheral vision.
 */
function ConsultationCard({ consultation }: { consultation: ConsultationRequest }) {
  const flags = detectRedFlags(consultation.description);
  const urgent = requiresInPersonCare(consultation) && isOpen(consultation.status);

  return (
    <Link href={`/consultations/${consultation.id}`} className="group flex">
      <article
        className={cn(
          'surface-card-interactive gap-stack-md relative flex w-full flex-col p-5',
          urgent && 'border-l-destructive border-l-4',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                'text-label-md flex size-10 shrink-0 items-center justify-center rounded-full font-bold',
                urgent
                  ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                  : 'bg-primary-fixed text-on-primary-fixed',
              )}
            >
              {initials(consultation.patient.fullName)}
            </span>
            <div className="min-w-0">
              <p className="text-title-md text-on-surface truncate">
                {consultation.patient.fullName}
              </p>
              <p className="text-label-md text-muted-foreground mt-0.5 flex items-center gap-1">
                <Clock className="size-3" />
                <RelativeTime date={consultation.createdAt} />
              </p>
            </div>
          </div>
          <ConsultationStatusBadge status={consultation.status} />
        </div>

        {/* The patient's own words, verbatim, in a recessed panel — the one
            block on the card that is quoted rather than summarised. */}
        <div className="bg-surface-container-low border-border rounded-md border p-3">
          <p className="text-label-md text-muted-foreground mb-1">Motif / Symptômes</p>
          <p className="text-body-md text-on-surface line-clamp-3">{consultation.description}</p>
        </div>

        <div className="text-label-md text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            {consultation.durationDays} jour{consultation.durationDays > 1 ? 's' : ''}
          </span>
          <span aria-hidden>·</span>
          <span>{severityLabel(consultation.severity)}</span>
          {consultation.temperatureC && (
            <>
              <span aria-hidden>·</span>
              <span className="tabular">{consultation.temperatureC.toFixed(1)} °C</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {consultation.patient.insurerName ? (
            <Badge variant="secondary">
              {consultation.patient.insurerName} · {consultation.patient.coverageRateBps / 100}%
            </Badge>
          ) : (
            <Badge variant="outline">Sans assurance</Badge>
          )}
          {flags.map((flag) => (
            <Badge key={flag.code} variant="danger">
              <AlertTriangle aria-hidden />
              {flag.label}
            </Badge>
          ))}
          {consultation.status === ConsultationStatus.ORDONNANCE_EMISE && (
            <Badge variant="success">
              <FileText aria-hidden />
              Ordonnance délivrée
            </Badge>
          )}
        </div>

        <div
          className={cn(
            'text-label-md mt-auto flex h-10 items-center justify-center gap-2 rounded-md transition-colors',
            urgent
              ? 'bg-primary text-primary-foreground group-hover:bg-primary-strong'
              : 'border-border text-on-surface group-hover:bg-surface-container-low border',
          )}
        >
          Ouvrir la consultation
          <ArrowRight className="size-4" />
        </div>
      </article>
    </Link>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
