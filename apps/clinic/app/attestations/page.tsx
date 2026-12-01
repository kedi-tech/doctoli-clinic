'use client';

import { Building2, ShieldCheck, ShieldX } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { AttestationStatusBadge } from '@/components/status-badge';
import { Button } from '@doctoli/console-ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@doctoli/console-ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@doctoli/console-ui/dialog';
import { Label } from '@doctoli/console-ui/label';
import { Separator } from '@doctoli/console-ui/separator';
import { Textarea } from '@doctoli/console-ui/textarea';
import { AttestationStatus } from '@doctoli/domain/prescription';
import { useStore } from '@/lib/store';

/**
 * Pharmacies asking "did you write this?".
 *
 * The refusal path is the one that matters: confirming is routine, and
 * refusing is how a forged prescription in this clinic's name gets stopped
 * before an insurer is billed under it. So refusing requires a written reason
 * — it goes into the claim file and, if it is a forgery, into a complaint.
 */
export default function AttestationsPage() {
  const { attestations, decideAttestation } = useStore();
  const [refusing, setRefusing] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const pending = attestations.filter((a) => a.status === AttestationStatus.EN_ATTENTE);
  const decided = attestations.filter((a) => a.status !== AttestationStatus.EN_ATTENTE);

  return (
    <div className="p-container-margin mx-auto w-full max-w-4xl">
      <header className="mb-stack-lg flex flex-col gap-1">
        <h1 className="text-display-lg text-on-surface">Attestations</h1>
        <p className="text-body-md text-muted-foreground">
          Une pharmacie a une ordonnance assurée à votre nom et demande confirmation. Votre réponse
          part avec la demande de remboursement.
        </p>
      </header>

      {pending.length > 0 && (
        <section className="mb-8 flex flex-col gap-4">
          <h2 className="text-label-md text-muted-foreground uppercase">
            En attente ({pending.length})
          </h2>
          {pending.map((request) => (
            <Card key={request.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle>{request.patientName}</CardTitle>
                    <CardDescription className="mt-1 flex items-center gap-1.5">
                      <Building2 className="size-3" />
                      {request.pharmacyName} · commande {request.orderId}
                    </CardDescription>
                  </div>
                  <AttestationStatusBadge status={request.status} />
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                <dl className="bg-surface-container-low border-border grid gap-4 rounded-md border p-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-label-md text-muted-foreground">Né(e) le</dt>
                    <dd className="text-body-md tabular mt-0.5 font-medium">
                      {request.patientDateOfBirth.toLocaleDateString('fr-FR')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-label-md text-muted-foreground">Prescripteur déclaré</dt>
                    <dd className="text-body-md mt-0.5 font-medium">
                      {request.claimedPrescriberName ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-label-md text-muted-foreground">Assureur</dt>
                    <dd className="text-body-md mt-0.5 font-medium">{request.insurerName}</dd>
                  </div>
                </dl>

                {request.prescriptionImageUri && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={request.prescriptionImageUri}
                    alt="Ordonnance transmise par la pharmacie"
                    className="h-48 w-36 rounded-lg border object-cover"
                  />
                )}

                <Separator />

                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={async () => {
                      try {
                        await decideAttestation(request.id, true);
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : 'Action impossible. Réessayez.');
                        return;
                      }
                      toast.success('Attestation confirmée', {
                        description: `${request.pharmacyName} peut facturer ${request.insurerName}.`,
                      });
                    }}
                  >
                    <ShieldCheck className="size-4" />
                    Confirmer
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      setRefusing(request.id);
                      setReason('');
                    }}
                  >
                    <ShieldX className="size-4" />
                    Refuser
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-label-md text-muted-foreground uppercase">Historique</h2>
        {decided.map((request) => (
          <Card key={request.id}>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{request.patientName}</CardTitle>
                  <CardDescription className="mt-1">
                    {request.pharmacyName} · {request.orderId} ·{' '}
                    {request.decidedAt?.toLocaleDateString('fr-FR')} par {request.decidedBy}
                  </CardDescription>
                </div>
                <AttestationStatusBadge status={request.status} />
              </div>
            </CardHeader>
            {request.reason && (
              <CardContent>
                <p className="text-muted-foreground text-sm">{request.reason}</p>
              </CardContent>
            )}
          </Card>
        ))}

        {decided.length === 0 && (
          <Card>
            <CardContent className="text-muted-foreground py-8 text-center text-sm">
              Aucune décision enregistrée.
            </CardContent>
          </Card>
        )}
      </section>

      <Dialog open={refusing !== null} onOpenChange={(open) => !open && setRefusing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refuser l’attestation</DialogTitle>
            <DialogDescription>
              La pharmacie ne pourra pas facturer l’assurance. Indiquez ce que vous avez constaté —
              ce motif est joint au dossier.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="refusal-reason">Motif</Label>
            <Textarea
              id="refusal-reason"
              rows={4}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Aucun passage de ce patient à cette date ; le prescripteur indiqué n’exerce pas ici."
            />
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setRefusing(null)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              disabled={reason.trim().length < 10}
              onClick={async () => {
                if (!refusing) return;
                try {
                  await decideAttestation(refusing, false, reason.trim());
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Action impossible. Réessayez.');
                  return;
                }
                setRefusing(null);
                toast.error('Attestation refusée', {
                  description: 'La pharmacie et l’assureur en sont informés.',
                });
              }}
            >
              Refuser l’attestation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
