import { AlertTriangle, Check, CircleDot, Clock, FileText, X } from 'lucide-react';

import { Badge } from '@doctoli/console-ui/badge';
import { ConsultationStatus, statusLabel } from '@doctoli/domain/clinic-consultation';
import { AttestationStatus, attestationLabel } from '@doctoli/domain/prescription';
import { cn } from '@doctoli/console-ui/utils';

/**
 * Status is carried by a tinted chip and an icon, never by colour alone —
 * the design system's accessibility rule, and the reason each row below names
 * a glyph as well as a variant.
 */
type Variant = 'info' | 'success' | 'warning' | 'danger' | 'secondary';

const CONSULTATION_STYLE: Record<
  ConsultationStatus,
  { variant: Variant; icon: typeof Check }
> = {
  NOUVELLE: { variant: 'info', icon: CircleDot },
  EN_EXAMEN: { variant: 'warning', icon: Clock },
  REPONDUE: { variant: 'success', icon: Check },
  ORDONNANCE_EMISE: { variant: 'success', icon: FileText },
  ORIENTEE_URGENCE: { variant: 'danger', icon: AlertTriangle },
  CLOTUREE: { variant: 'secondary', icon: Check },
};

export function ConsultationStatusBadge({
  status,
  className,
}: {
  status: ConsultationStatus;
  className?: string;
}) {
  const { variant, icon: Icon } = CONSULTATION_STYLE[status];
  return (
    <Badge variant={variant} className={cn(className)}>
      <Icon aria-hidden />
      {statusLabel(status)}
    </Badge>
  );
}

const ATTESTATION_STYLE: Record<AttestationStatus, { variant: Variant; icon: typeof Check }> = {
  en_attente: { variant: 'warning', icon: Clock },
  confirmee: { variant: 'success', icon: Check },
  refusee: { variant: 'danger', icon: X },
};

export function AttestationStatusBadge({ status }: { status: AttestationStatus }) {
  const { variant, icon: Icon } = ATTESTATION_STYLE[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {attestationLabel(status)}
    </Badge>
  );
}
