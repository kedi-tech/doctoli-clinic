import { Stethoscope } from 'lucide-react';

/**
 * Shown while the stored session is read back.
 *
 * Same wordmark and same blue as the patient app's splash and the pharmacy
 * counter's, because a clinician who also has the patient app on their phone
 * should recognise this as the same product. The window it covers is short —
 * one localStorage read — but without it every reload flashes the sign-in
 * screen at someone who is already signed in.
 */
export function BrandSplash({ subtitle = 'Espace praticien' }: { subtitle?: string }) {
  return (
    <div className="bg-primary fixed inset-0 z-50 flex flex-col items-center justify-center gap-4">
      <div className="flex size-16 items-center justify-center rounded-xl bg-white/15">
        <Stethoscope className="size-8 text-white" />
      </div>
      <span className="text-display-lg tracking-[2px] text-white">DÔCTÔLI</span>
      <div className="h-0.5 w-12 rounded-full bg-white/70" />
      <p className="text-label-md text-white/90 uppercase">{subtitle}</p>
    </div>
  );
}
