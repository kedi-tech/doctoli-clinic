'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@doctoli/console-ui/badge';
import { Button } from '@doctoli/console-ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@doctoli/console-ui/card';
import { Input } from '@doctoli/console-ui/input';
import { Label } from '@doctoli/console-ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@doctoli/console-ui/select';
import { Separator } from '@doctoli/console-ui/separator';
import { Textarea } from '@doctoli/console-ui/textarea';
import {
  DEFAULT_VALIDITY_DAYS,
  DispensingClass,
  isRemotelyPrescribable,
  type Prescription,
  type PrescriptionLine,
} from '@doctoli/domain/prescription';
import { MemberScanner } from '@/components/member-scanner';
import { USE_BACKEND } from '@/lib/backend/client';
import { useDoctor } from '@/lib/session';
import { useStore } from '@/lib/store';

/**
 * The ordonnance, written line by line.
 *
 * Two things are enforced here rather than left to the prescriber's memory:
 * liste II cannot be issued remotely at all, and every line needs a posology.
 * "Amoxicilline 500mg" with no dosage is not a prescription, it is a note — and
 * the pharmacist who has to guess what the doctor meant is exactly the failure
 * this product exists to remove.
 */
export function PrescriptionComposer({
  source,
  patientName,
  onCancel,
  onIssued,
}: {
  /**
   * What the ordonnance answers: a teleconsultation (with a reply to the
   * patient), or a visit at the establishment, linked to its care voucher.
   */
  source: { kind: 'consultation'; consultationId: string } | { kind: 'voucher'; voucherId: string };
  patientName: string;
  onCancel: () => void;
  onIssued: (prescription: Prescription) => void;
}) {
  const { issuePrescription, issueVoucherPrescription } = useStore();
  const needsReply = source.kind === 'consultation';
  const { doctor, clinic } = useDoctor();

  const [diagnosis, setDiagnosis] = useState('');
  // The server's refusal (French), shown above the buttons.
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [validityDays, setValidityDays] = useState(DEFAULT_VALIDITY_DAYS);
  const [replyBody, setReplyBody] = useState('');
  const [lines, setLines] = useState<PrescriptionLine[]>([blankLine()]);
  // A visit prescription on the server needs the patient's QR, scanned at the
  // moment of issuing (a QR lives 120 s). The mock finds the patient itself.
  const needsQr = source.kind === 'voucher' && USE_BACKEND;
  const [scanning, setScanning] = useState(false);

  async function issue(memberQr?: string) {
    const common = {
      diagnosis: diagnosis.trim(),
      validityDays,
      lines: lines.map((line) => ({ ...line, label: line.label.trim() })),
    };
    setSubmitError(null);
    try {
      onIssued(
        await (source.kind === 'consultation'
          ? issuePrescription({
              ...common,
              consultationId: source.consultationId,
              replyBody: replyBody.trim(),
            })
          : issueVoucherPrescription({ ...common, voucherId: source.voucherId, memberQr })),
      );
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Émission impossible.');
    }
  }

  const complete =
    diagnosis.trim().length > 2 &&
    (!needsReply || replyBody.trim().length > 10) &&
    lines.length > 0 &&
    lines.every(
      (line) =>
        line.label.trim().length > 2 &&
        line.posology.trim().length > 2 &&
        isRemotelyPrescribable(line),
    );

  function update(id: string, patch: Partial<PrescriptionLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ordonnance pour {patientName}</CardTitle>
        {/* Whoever is actually at the console, not a constant: this is the
            signature the store will stamp on the document, and showing a
            different name here than the one that gets written is how a
            prescription ends up attributed to someone who never saw it. */}
        <CardDescription>
          {clinic.name} · {doctor.name} · {doctor.licence}
          {source.kind === 'voucher' && (
            <>
              {' '}
              · Bon <span className="tabular font-mono">{source.voucherId}</span>
            </>
          )}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="diagnosis">Diagnostic retenu</Label>
            <Input
              id="diagnosis"
              value={diagnosis}
              onChange={(event) => setDiagnosis(event.target.value)}
              placeholder="Angine probablement virale"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="validity">Validité</Label>
            <Select
              value={String(validityDays)}
              onValueChange={(value) => setValidityDays(Number(value))}
            >
              <SelectTrigger id="validity">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">7 jours — traitement aigu</SelectItem>
                <SelectItem value="30">30 jours</SelectItem>
                <SelectItem value="90">90 jours — traitement chronique</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Separator />

        <div className="flex flex-col gap-4">
          {lines.map((line, index) => (
            <div
              key={line.id}
              className="border-border bg-surface-container-low/60 flex flex-col gap-3 rounded-md border p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-label-md text-muted-foreground uppercase">
                  Ligne {index + 1}
                </span>
                {lines.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setLines((current) => current.filter((l) => l.id !== line.id))}
                  >
                    <Trash2 className="size-4" />
                    Retirer
                  </Button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`label-${line.id}`}>Médicament et dosage</Label>
                  <Input
                    id={`label-${line.id}`}
                    value={line.label}
                    onChange={(event) => update(line.id, { label: event.target.value })}
                    placeholder="Amoxicilline 500mg"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`class-${line.id}`}>Classification</Label>
                  <Select
                    value={line.dispensingClass}
                    onValueChange={(value) =>
                      update(line.id, { dispensingClass: value as PrescriptionLine['dispensingClass'] })
                    }
                  >
                    <SelectTrigger id={`class-${line.id}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={DispensingClass.LIBRE}>Sans ordonnance</SelectItem>
                      <SelectItem value={DispensingClass.LISTE_I}>Liste I</SelectItem>
                      <SelectItem value={DispensingClass.LISTE_II}>Liste II</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`posology-${line.id}`}>Posologie</Label>
                  <Input
                    id={`posology-${line.id}`}
                    value={line.posology}
                    onChange={(event) => update(line.id, { posology: event.target.value })}
                    placeholder="1 gélule × 3/jour, pendant les repas"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={`duration-${line.id}`}>Durée (jours)</Label>
                  <Input
                    id={`duration-${line.id}`}
                    type="number"
                    min={1}
                    value={line.durationDays}
                    onChange={(event) =>
                      update(line.id, { durationDays: Number(event.target.value) || 1 })
                    }
                  />
                </div>
              </div>

              {!isRemotelyPrescribable(line) && (
                <div className="bg-error-container text-on-error-container text-body-sm rounded-md p-3">
                  Un médicament de liste II ne peut pas être prescrit en téléconsultation. Le
                  patient doit être vu physiquement.
                </div>
              )}
            </div>
          ))}

          <Button
            variant="outline"
            className="self-start"
            onClick={() => setLines((current) => [...current, blankLine()])}
          >
            <Plus className="size-4" />
            Ajouter une ligne
          </Button>
        </div>

        <Separator />

        {needsReply && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="composer-reply">Message accompagnant l’ordonnance</Label>
            <Textarea
              id="composer-reply"
              rows={4}
              value={replyBody}
              onChange={(event) => setReplyBody(event.target.value)}
              placeholder="Ce que le patient doit surveiller, et dans quel cas consulter physiquement."
            />
          </div>
        )}

        {submitError && (
          <p role="alert" className="text-destructive text-body-sm">
            {submitError}
          </p>
        )}
        {scanning && (
          <div className="flex flex-col gap-2">
            <p className="text-body-sm text-muted-foreground">
              Scannez le QR de {patientName} pour signer l’ordonnance. L’ordonnance part dès la lecture.
            </p>
            <MemberScanner
              onCode={(raw) => {
                setScanning(false);
                void issue(raw);
              }}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={!complete || scanning}
            onClick={() => (needsQr ? setScanning(true) : void issue())}
          >
            {needsQr ? 'Scanner le QR et délivrer' : 'Délivrer l’ordonnance'}
          </Button>
          <Button variant="ghost" onClick={scanning ? () => setScanning(false) : onCancel}>
            {scanning ? 'Annuler le scan' : 'Annuler'}
          </Button>
          <Badge variant="outline" className="ml-auto">
            Valable {validityDays} jours
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}

function blankLine(): PrescriptionLine {
  return {
    id: `pl-${Math.random().toString(36).slice(2, 8)}`,
    label: '',
    dispensingClass: DispensingClass.LIBRE,
    posology: '',
    durationDays: 5,
  };
}
