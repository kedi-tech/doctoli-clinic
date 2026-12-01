'use client';

import { FilePenLine, Printer, ReceiptText } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@doctoli/console-ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@doctoli/console-ui/card';
import { Separator } from '@doctoli/console-ui/separator';
import { splitShares } from '@doctoli/domain/care-voucher';
import { remainingCeiling, type Beneficiary, type InsuredMember } from '@doctoli/domain/coverage';
import { formatGnf } from '@doctoli/domain/money';
import {
  formatConakryDateTime,
  relationLabel,
  type Act,
  type VoucherRecord,
} from '@/lib/domain/front-desk';
import { cn } from '@doctoli/console-ui/utils';

/**
 * Picks the act and shows, before anything is issued, what the insurer pays
 * and what the patient pays: the patient hears their ticket modérateur before
 * care, not at the till afterwards.
 */
export function VoucherForm({
  member,
  beneficiary,
  acts,
  onIssue,
}: {
  member: InsuredMember;
  beneficiary: Beneficiary;
  acts: Act[];
  /** Issues the voucher; throws with a French message on refusal. */
  onIssue: (actCode: string) => void | Promise<void>;
}) {
  const [actCode, setActCode] = useState(acts[0]?.code ?? '');
  const [error, setError] = useState<string | null>(null);
  // Set before the call and kept after success: one click, one voucher.
  const [issuing, setIssuing] = useState(false);
  const act = acts.find((a) => a.code === actCode);
  const preview = act
    ? splitShares(act.tariff, beneficiary.coverageRateBps, remainingCeiling(member))
    : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ReceiptText className="size-5" aria-hidden />
          Bon de prise en charge
        </CardTitle>
        <CardDescription>Choisissez l’acte prévu pour {beneficiary.fullName}.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Acte</legend>
          {acts.map((candidate) => (
            <label
              key={candidate.code}
              className={cn(
                'border-border flex cursor-pointer items-center justify-between gap-3 rounded-md border px-4 py-3 transition-colors',
                candidate.code === actCode
                  ? 'border-primary bg-primary-fixed/40'
                  : 'hover:bg-surface-container-high',
              )}
            >
              <span className="flex items-center gap-3">
                <input
                  type="radio"
                  name="act"
                  value={candidate.code}
                  checked={candidate.code === actCode}
                  onChange={() => {
                    setActCode(candidate.code);
                    setError(null);
                  }}
                  className="accent-primary"
                />
                <span className="text-body-md">{candidate.label}</span>
              </span>
              <span className="text-body-md tabular font-semibold">{formatGnf(candidate.tariff)}</span>
            </label>
          ))}
        </fieldset>

        {preview && (
          <dl className="bg-surface-container-low flex flex-col gap-2 rounded-md p-4">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-body-md">Part assureur</dt>
              <dd className="text-body-md tabular font-semibold">{formatGnf(preview.insurerShare)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-body-md">Part patient (ticket modérateur)</dt>
              <dd className="text-headline-md tabular font-bold">{formatGnf(preview.patientShare)}</dd>
            </div>
          </dl>
        )}

        {error && (
          <p className="bg-error-container text-on-error-container text-body-sm rounded-md p-3" role="alert">
            {error}
          </p>
        )}

        <Button
          className="self-start"
          disabled={!act || issuing}
          onClick={async () => {
            if (issuing) return;
            setIssuing(true);
            try {
              await onIssue(actCode);
            } catch (caught) {
              setIssuing(false);
              setError(caught instanceof Error ? caught.message : 'Émission impossible.');
            }
          }}
        >
          Émettre le bon
        </Button>
      </CardContent>
    </Card>
  );
}

/**
 * The issued voucher, laid out to be printed and handed to the patient.
 * Doctors also get the way into the e-prescription; the front desk does not.
 */
export function VoucherSummary({
  record,
  onWritePrescription,
}: {
  record: VoucherRecord;
  /** Present for doctors only. */
  onWritePrescription?: () => void;
}) {
  const { voucher } = record;
  return (
    <Card id="voucher-summary" className="print:border-0 print:shadow-none">
      <CardHeader>
        <CardTitle>Bon de prise en charge</CardTitle>
        <CardDescription className="tabular font-mono">{voucher.id}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <Row label="Patient" value={`${record.patientName} (${relationLabel(record.relation)})`} />
          <Row label="Assureur" value={record.insurerName} />
          <Row label="Établissement" value={record.establishmentName} />
          <Row label="Date" value={`${formatConakryDateTime(voucher.issuedAt)} (heure de Conakry)`} />
          <Row label="Acte" value={voucher.act} />
          <Row label="Tarif" value={formatGnf(voucher.tariff)} />
        </dl>
        <Separator />
        <dl className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-body-md">Part assureur</dt>
            <dd className="text-body-md tabular font-semibold">{formatGnf(voucher.insurerShare)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-body-md">Part patient (ticket modérateur)</dt>
            <dd className="text-headline-md tabular font-bold">{formatGnf(voucher.patientShare)}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" />
            Imprimer le bon
          </Button>
          {onWritePrescription && (
            <Button onClick={onWritePrescription}>
              <FilePenLine className="size-4" />
              Rédiger l’ordonnance électronique
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-label-xs text-muted-foreground uppercase">{label}</dt>
      <dd className="text-body-md tabular font-semibold">{value}</dd>
    </div>
  );
}
