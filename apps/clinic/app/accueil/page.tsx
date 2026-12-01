'use client';

import { RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { MemberScanner } from '@/components/member-scanner';
import { RightsPanel } from '@/components/rights-panel';
import { Button } from '@doctoli/console-ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@doctoli/console-ui/card';
import { VoucherForm, VoucherSummary } from '@/components/voucher-form';
import { findBeneficiary } from '@doctoli/domain/coverage';
import type { MemberQrRejection } from '@doctoli/domain/member-qr';
import { formatGnf } from '@doctoli/domain/money';
import { demoToolsEnabled } from '@/lib/domain/demo';
import { formatConakryDateTime, networkCheck, type NetworkCheck } from '@/lib/domain/front-desk';
import { useAccount } from '@/lib/session';
import { useStore } from '@/lib/store';

// Read as literal `process.env.X` so Next inlines them at build time.
const SHOW_DEMO_TOOLS = demoToolsEnabled({
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_DOCTOLI_DEMO: process.env.NEXT_PUBLIC_DOCTOLI_DEMO,
});

type Scan =
  | { kind: 'idle' }
  | { kind: 'rejected'; reason: MemberQrRejection; message?: string }
  | { kind: 'verified'; memberId: string; beneficiaryId: string; network?: NetworkCheck };

/**
 * Reception: scan the patient's member QR, see their rights at once, issue
 * the care voucher, and tell the patient what they will pay before care.
 */
export default function ReceptionPage() {
  const router = useRouter();
  const { account, clinic } = useAccount();
  const { members, vouchers, acts, issueCareVoucher, checkMemberQr } = useStore();
  const [scan, setScan] = useState<Scan>({ kind: 'idle' });
  const [issuedId, setIssuedId] = useState<string | null>(null);
  // Bumped to remount the scanner, which restarts the camera.
  const [scanRound, setScanRound] = useState(0);

  async function handleCode(raw: string) {
    // The mock checks against the clock at the moment of the scan; the server
    // checks the signature, the clock and the network itself.
    const result = await checkMemberQr(raw);
    setIssuedId(null);
    setScan(
      result.ok
        ? { kind: 'verified', memberId: result.memberId, beneficiaryId: result.beneficiaryId, network: result.network }
        : { kind: 'rejected', reason: result.reason, message: result.message },
    );
  }

  function reset() {
    setScan({ kind: 'idle' });
    setIssuedId(null);
    setScanRound((n) => n + 1);
  }

  // Always the current member, so the ceiling shown reflects vouchers just issued.
  const member = scan.kind === 'verified' ? members.find((m) => m.id === scan.memberId) : undefined;
  const beneficiary =
    member && scan.kind === 'verified' ? findBeneficiary(member, scan.beneficiaryId) : undefined;
  const network = member && scan.kind === 'verified' ? (scan.network ?? networkCheck(clinic, member)) : undefined;
  const issued = issuedId ? vouchers.find((v) => v.voucher.id === issuedId) : undefined;

  return (
    <div className="p-container-margin mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div className="flex flex-col gap-1">
          <h1 className="text-display-lg text-on-surface">Accueil</h1>
          <p className="text-body-md text-muted-foreground">
            Vérifiez les droits de l’assuré et émettez son bon de prise en charge avant les soins.
          </p>
        </div>
        {scan.kind !== 'idle' && (
          <Button variant="outline" onClick={reset}>
            <RotateCcw className="size-4" />
            Patient suivant
          </Button>
        )}
      </header>

      {scan.kind === 'idle' && (
        <MemberScanner
          key={scanRound}
          onCode={handleCode}
          demoMembers={SHOW_DEMO_TOOLS ? members : undefined}
        />
      )}

      <div className="print:hidden">
        {scan.kind === 'rejected' && <RightsPanel kind="rejected" reason={scan.reason} message={scan.message} />}
        {member && beneficiary && network && (
          <RightsPanel kind="verified" member={member} beneficiary={beneficiary} network={network} />
        )}
      </div>

      {member && beneficiary && network?.ok && !issued && (
        <div className="print:hidden">
          <VoucherForm
            member={member}
            beneficiary={beneficiary}
            acts={acts}
            onIssue={async (actCode) => {
              const record = await issueCareVoucher({
                memberId: member.id,
                beneficiaryId: beneficiary.id,
                actCode,
              });
              setIssuedId(record.voucher.id);
              toast.success(`Bon ${record.voucher.id} émis`, {
                description: `Le patient règle ${formatGnf(record.voucher.patientShare)}.`,
              });
            }}
          />
        </div>
      )}

      {issued && (
        <VoucherSummary
          record={issued}
          onWritePrescription={
            account.role === 'medecin'
              ? () => router.push(`/ordonnances?bon=${encodeURIComponent(issued.voucher.id)}`)
              : undefined
          }
        />
      )}

      {vouchers.length > 0 && (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle>Bons émis</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {vouchers.map(({ voucher, patientName }) => (
              <div
                key={voucher.id}
                className="text-body-sm flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2"
              >
                <span className="tabular font-mono">{voucher.id}</span>
                <span className="flex-1 font-semibold">{patientName}</span>
                <span className="text-muted-foreground">{voucher.act}</span>
                <span className="tabular">{formatConakryDateTime(voucher.issuedAt)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
