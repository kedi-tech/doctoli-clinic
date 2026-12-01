'use client';

import { AlertTriangle, ArrowLeft, CheckCircle2, FileText, Siren } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { PrescriptionComposer } from '@/components/prescription-composer';
import { RelativeTime } from '@doctoli/console-ui/relative-time';
import { ConsultationStatusBadge } from '@/components/status-badge';
import { Button } from '@doctoli/console-ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@doctoli/console-ui/card';
import { Label } from '@doctoli/console-ui/label';
import { Separator } from '@doctoli/console-ui/separator';
import { Textarea } from '@doctoli/console-ui/textarea';
import {
  ConsultationStatus,
  detectRedFlags,
  hasFeverConcern,
  isOpen,
  severityLabel,
} from '@doctoli/domain/clinic-consultation';
import { useStore } from '@/lib/store';

const EMERGENCY_TEMPLATE =
  'Au vu de ce que vous décrivez, je ne peux pas vous répondre à distance sans prendre de risque. ' +
  'Présentez-vous dès maintenant aux urgences les plus proches, ou appelez le 115. ' +
  'N’attendez pas que cela passe et ne prenez aucun médicament d’ici là.';

export function ConsultationDetail({ id }: { id: string }) {
  const router = useRouter();
  const { consultations, prescriptions, claim, reply, referToEmergency, close } = useStore();
  const consultation = consultations.find((c) => c.id === id);

  const [body, setBody] = useState('');
  const [composing, setComposing] = useState(false);

  if (!consultation) {
    return (
      <div className="p-container-margin mx-auto w-full max-w-3xl">
        <p className="text-muted-foreground">Consultation introuvable.</p>
        <Button variant="link" onClick={() => router.push('/')} className="px-0">
          Retour aux consultations
        </Button>
      </div>
    );
  }

  const flags = detectRedFlags(consultation.description);
  const feverConcern = hasFeverConcern(consultation);
  const mustRefer = flags.length > 0 || feverConcern;
  const open = isOpen(consultation.status);
  const issued = prescriptions.find((p) => p.id === consultation.issuedPrescriptionId);

  return (
    <div className="p-container-margin mx-auto w-full max-w-3xl">
      <Link
        href="/"
        className="text-muted-foreground hover:text-primary text-label-md mb-stack-md inline-flex items-center gap-1.5 transition-colors"
      >
        <ArrowLeft className="size-4" />
        Consultations
      </Link>

      <header className="mb-stack-lg flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-headline-lg text-on-surface">{consultation.patient.fullName}</h1>
          <p className="text-muted-foreground text-body-sm mt-1">
            {consultation.patient.dateOfBirth.toLocaleDateString('fr-FR')} ·{' '}
            {consultation.patient.phone} ·{' '}
            {consultation.patient.insurerName
              ? `${consultation.patient.insurerName} (${consultation.patient.coverageRateBps / 100} %)`
              : 'sans assurance'}
          </p>
        </div>
        <ConsultationStatusBadge status={consultation.status} />
      </header>

      {/* The triage banner sits above the patient's words on purpose: a
          clinician skimming twenty of these must not have to reach the bottom
          of the description to learn this one is different. */}
      {mustRefer && open && (
        <Card className="border-destructive bg-error-container/35 mb-stack-lg">
          <CardHeader>
            <CardTitle className="text-on-error-container flex items-center gap-2">
              <AlertTriangle className="size-4" />
              À orienter — ne pas traiter par message
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {flags.map((flag) => (
              <div key={flag.code}>
                <p className="text-body-md font-semibold">{flag.label}</p>
                <p className="text-muted-foreground text-body-sm">{flag.rationale}</p>
              </div>
            ))}
            {feverConcern && (
              <div>
                <p className="text-body-md font-semibold">Fièvre élevée prolongée</p>
                <p className="text-muted-foreground text-body-sm">
                  {consultation.temperatureC?.toFixed(1)} °C depuis {consultation.durationDays}{' '}
                  jours : un paludisme grave ou une infection bactérienne doit être écarté par un
                  examen et un test.
                </p>
              </div>
            )}
            {/* Solid rather than the style's soft destructive: this is the
                most consequential control in the console, and it has to read
                as heavier than "Refuser" in a list does. */}
            <Button
              variant="destructive"
              className="bg-destructive hover:bg-destructive/90 self-start text-white"
              onClick={async () => {
                try {
                  await referToEmergency(consultation.id, EMERGENCY_TEMPLATE);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Action impossible. Réessayez.');
                  return;
                }
                toast.success('Patient orienté vers les urgences', {
                  description: 'Il reçoit la consigne immédiatement dans son application.',
                });
              }}
            >
              <Siren className="size-4" />
              Orienter vers les urgences
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="mb-stack-lg">
        <CardHeader>
          <CardTitle>Ce que décrit le patient</CardTitle>
          <CardDescription>
            Depuis {consultation.durationDays} jour{consultation.durationDays > 1 ? 's' : ''} ·
            gêne {severityLabel(consultation.severity).toLowerCase()}
            {consultation.temperatureC ? ` · ${consultation.temperatureC.toFixed(1)} °C` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* Verbatim, never summarised: the exact words are part of the
              record, so they sit in a quoted panel rather than as body copy. */}
          <p className="bg-surface-container-low border-border text-body-md text-on-surface rounded-md border p-4 leading-relaxed">
            {consultation.description}
          </p>

          {(consultation.knownAllergies || consultation.currentTreatments) && (
            <>
              <Separator />
              {/* Allergies are the one field on this card that changes what
                  may be prescribed, so it is badged rather than set as prose. */}
              <dl className="grid gap-4 sm:grid-cols-2">
                {consultation.knownAllergies && (
                  <div className="bg-warning-container/40 border-warning-container rounded-md border p-3">
                    <dt className="text-label-md text-on-warning-container">
                      Allergies déclarées
                    </dt>
                    <dd className="text-body-md text-on-surface mt-0.5 font-medium">
                      {consultation.knownAllergies}
                    </dd>
                  </div>
                )}
                {consultation.currentTreatments && (
                  <div className="bg-surface-container-low border-border rounded-md border p-3">
                    <dt className="text-label-md text-muted-foreground">Traitements en cours</dt>
                    <dd className="text-body-md text-on-surface mt-0.5 font-medium">
                      {consultation.currentTreatments}
                    </dd>
                  </div>
                )}
              </dl>
            </>
          )}

          {consultation.attachmentUris.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {consultation.attachmentUris.map((uri) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={uri}
                  src={uri}
                  alt="Photo envoyée par le patient"
                  className="h-32 w-32 rounded-lg border object-cover"
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {consultation.reply && (
        <Card className="mb-stack-lg border-l-primary border-l-4">
          <CardHeader>
            <CardTitle>Votre réponse</CardTitle>
            {/* Relative, not a wall-clock time: the seed timestamps differ by
                milliseconds between the server pass and the client one, and a
                minute-precision clock straddling a boundary is a hydration
                mismatch. `RelativeTime` renders after mount, so both agree. */}
            <CardDescription>
              {consultation.reply.author} · <RelativeTime date={consultation.reply.sentAt} />
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-body-md leading-relaxed">{consultation.reply.body}</p>
            {issued && (
              <Link
                href="/ordonnances"
                className="bg-success-container text-on-success-container text-body-sm hover:bg-success-container/70 flex items-center gap-2 rounded-md p-3 font-medium transition-colors"
              >
                <FileText className="size-4" />
                Ordonnance {issued.id} délivrée — {issued.lines.length} ligne(s)
              </Link>
            )}
          </CardContent>
        </Card>
      )}

      {open && !composing && (
        <Card>
          <CardHeader>
            <CardTitle>Répondre</CardTitle>
            <CardDescription>
              Le patient reçoit votre réponse dans son application, avec votre nom et l’heure.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {consultation.status === ConsultationStatus.NOUVELLE && (
              <Button variant="outline" className="self-start" onClick={() => void claim(consultation.id).catch((e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible. Réessayez.'))}>
                <CheckCircle2 className="size-4" />
                Prendre en charge
              </Button>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="reply">Message au patient</Label>
              <Textarea
                id="reply"
                rows={5}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Ce que vous concluez, ce qu’il doit surveiller, et quand consulter physiquement."
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                disabled={body.trim().length < 10}
                onClick={async () => {
                  try {
                    await reply(consultation.id, body.trim());
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : 'Action impossible. Réessayez.');
                    return;
                  }
                  toast.success('Réponse envoyée');
                  setBody('');
                }}
              >
                Envoyer la réponse
              </Button>
              <Button
                variant="secondary"
                disabled={mustRefer}
                title={
                  mustRefer
                    ? 'Cette demande présente des signes d’alerte : orientez le patient plutôt que de prescrire.'
                    : undefined
                }
                onClick={() => setComposing(true)}
              >
                <FileText className="size-4" />
                Rédiger une ordonnance
              </Button>
              <Button variant="ghost" onClick={() => void close(consultation.id).catch((e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible. Réessayez.'))}>
                Clôturer sans réponse
              </Button>
            </div>

            {mustRefer && (
              <p className="text-muted-foreground text-label-md font-normal">
                La rédaction d’ordonnance est désactivée tant que les signes d’alerte ci-dessus
                n’ont pas été levés par un examen.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {open && composing && (
        <PrescriptionComposer
          source={{ kind: 'consultation', consultationId: consultation.id }}
          patientName={consultation.patient.fullName}
          onCancel={() => setComposing(false)}
          onIssued={(prescription) => {
            setComposing(false);
            toast.success(`Ordonnance ${prescription.id} délivrée`, {
              description: 'Le patient peut l’envoyer à une pharmacie depuis son application.',
            });
          }}
        />
      )}
    </div>
  );
}
