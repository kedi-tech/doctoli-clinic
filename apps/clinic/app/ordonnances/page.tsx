'use client';

import { CheckCircle2, Clock, ReceiptText } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { toast } from 'sonner';

import { PrescriptionComposer } from '@/components/prescription-composer';
import { Badge } from '@doctoli/console-ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@doctoli/console-ui/card';
import { Separator } from '@doctoli/console-ui/separator';
import { DispensingClass, isExpired } from '@doctoli/domain/prescription';
import { useStore } from '@/lib/store';

export default function PrescriptionsPage() {
  const { prescriptions } = useStore();

  return (
    <div className="p-container-margin mx-auto w-full max-w-4xl">
      <header className="mb-stack-lg flex flex-col gap-1">
        <h1 className="text-display-lg text-on-surface">Ordonnances délivrées</h1>
        <p className="text-body-md text-muted-foreground">
          Chaque ordonnance porte le prescripteur, l’établissement et une date d’expiration : c’est
          ce document que l’assureur rembourse et que la pharmacie doit pouvoir vérifier.
        </p>
      </header>

      {/* `?bon=<voucher id>` opens the composer for a visit at reception. Read
          under Suspense because search params are only known in the browser. */}
      <Suspense fallback={null}>
        <VoucherComposer />
      </Suspense>

      <div className="flex flex-col gap-4">
        {prescriptions.map((prescription) => {
          const expired = isExpired(prescription);
          return (
            <Card key={prescription.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle>
                      {prescription.patientName}
                      <span className="text-muted-foreground tabular ml-2 font-mono text-xs font-normal">
                        {prescription.id}
                      </span>
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {prescription.diagnosis ?? 'Sans diagnostic renseigné'} ·{' '}
                      {prescription.prescriberName}
                    </CardDescription>
                  </div>
                  {expired ? (
                    <Badge variant="outline">
                      <Clock aria-hidden />
                      Expirée
                    </Badge>
                  ) : (
                    <Badge variant="success">
                      <CheckCircle2 aria-hidden />
                      Valable
                    </Badge>
                  )}
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-3">
                {prescription.lines.map((line) => (
                  <div key={line.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-body-md font-semibold">{line.label}</span>
                    {line.dispensingClass !== DispensingClass.LIBRE && (
                      <Badge variant="warning">
                        Liste {line.dispensingClass === DispensingClass.LISTE_I ? 'I' : 'II'}
                      </Badge>
                    )}
                    <span className="text-muted-foreground text-body-sm">
                      — {line.posology} · {line.durationDays} jours
                    </span>
                  </div>
                ))}

                <Separator />

                <div className="text-muted-foreground text-label-md flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3" />
                    Délivrée le {prescription.issuedAt.toLocaleDateString('fr-FR')} · expire le{' '}
                    {prescription.expiresAt.toLocaleDateString('fr-FR')}
                  </span>
                  {prescription.voucherId && (
                    <span className="inline-flex items-center gap-1">
                      <ReceiptText className="size-3" />
                      Bon <span className="tabular font-mono">{prescription.voucherId}</span>
                    </span>
                  )}
                  {prescription.sentToPharmacy && (
                    <span className="text-success inline-flex items-center gap-1">
                      <CheckCircle2 className="size-3" />
                      Envoyée à {prescription.sentToPharmacy.pharmacyName} (
                      {prescription.sentToPharmacy.orderId})
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}

        {prescriptions.length === 0 && (
          <Card>
            <CardContent className="text-muted-foreground py-12 text-center">
              Aucune ordonnance délivrée pour l’instant.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

/**
 * The e-prescription written after a visit, pre-linked to the patient and the
 * care voucher issued at reception.
 */
function VoucherComposer() {
  const params = useSearchParams();
  const router = useRouter();
  const { vouchers } = useStore();
  const voucherId = params.get('bon');
  if (!voucherId) return null;

  const record = vouchers.find((v) => v.voucher.id === voucherId);
  if (!record) {
    return (
      <Card className="mb-stack-lg">
        <CardContent className="text-muted-foreground py-6">
          Bon de prise en charge {voucherId} introuvable pour cet établissement.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mb-stack-lg">
      <PrescriptionComposer
        source={{ kind: 'voucher', voucherId }}
        patientName={record.patientName}
        onCancel={() => router.replace('/ordonnances')}
        onIssued={(prescription) => {
          toast.success(`Ordonnance ${prescription.id} délivrée`, {
            description: `Liée au bon ${voucherId}.`,
          });
          router.replace('/ordonnances');
        }}
      />
    </div>
  );
}
