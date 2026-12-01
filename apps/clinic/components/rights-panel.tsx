'use client';

import { BadgeCheck, Ban, CircleAlert } from 'lucide-react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@doctoli/console-ui/card';
import { remainingCeiling, type Beneficiary, type InsuredMember } from '@doctoli/domain/coverage';
import { memberQrRejectionMessage, type MemberQrRejection } from '@doctoli/domain/member-qr';
import { formatGnf } from '@doctoli/domain/money';
import { formatRate, relationLabel, type NetworkCheck } from '@/lib/domain/front-desk';

/**
 * The answer to "is this patient covered here?", in one card.
 *
 * Either the member's rights (who, which insurer, at what rate, how much of
 * the annual ceiling is left) or why the code was refused. A member whose
 * insurer does not count this establishment in its network is shown, but
 * refused, so the receptionist can explain it rather than guess.
 */
export function RightsPanel(
  props:
    | { kind: 'rejected'; reason: MemberQrRejection; message?: string }
    | {
        kind: 'verified';
        member: InsuredMember;
        beneficiary: Beneficiary;
        network: NetworkCheck;
      },
) {
  if (props.kind === 'rejected') {
    return (
      <Card className="border-error-container">
        <CardContent className="flex items-start gap-3 py-6">
          <Ban className="text-on-error-container mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-body-md text-on-error-container font-semibold" role="alert">
            {props.message ?? memberQrRejectionMessage(props.reason)}
          </p>
        </CardContent>
      </Card>
    );
  }

  const { member, beneficiary, network } = props;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {network.ok ? (
            <>
              <BadgeCheck className="text-success size-5" aria-hidden />
              Droits vérifiés
            </>
          ) : (
            <>
              <CircleAlert className="text-on-error-container size-5" aria-hidden />
              Hors réseau
            </>
          )}
        </CardTitle>
        <CardDescription>Carte n° {member.memberNumber}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <Item label="Patient" value={beneficiary.fullName} />
          <Item label="Bénéficiaire" value={relationLabel(beneficiary.relation)} />
          <Item label="Assureur" value={member.insurerName} />
          <Item label="Taux de prise en charge" value={formatRate(beneficiary.coverageRateBps)} tabular />
        </dl>
        <p className="text-body-md tabular font-semibold">
          Plafond restant : {formatGnf(remainingCeiling(member))}
        </p>
        {!network.ok && (
          <div
            className="bg-error-container text-on-error-container text-body-sm flex items-start gap-2 rounded-md p-3"
            role="alert"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {network.message}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Item({ label, value, tabular }: { label: string; value: string; tabular?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-label-xs text-muted-foreground uppercase">{label}</dt>
      <dd className={tabular ? 'text-body-md tabular font-semibold' : 'text-body-md font-semibold'}>
        {value}
      </dd>
    </div>
  );
}
