/**
 * Whether demo-only tools (such as the member-QR generator at reception) are
 * shown.
 *
 * A front-desk user able to mint a fresh member QR would bypass the
 * patient-present proof the 120 s TTL exists for, so the tools are off in a
 * production build unless the demo flag is set explicitly.
 */
export function demoToolsEnabled(env: { NODE_ENV?: string; NEXT_PUBLIC_DOCTOLI_DEMO?: string }): boolean {
  return env.NEXT_PUBLIC_DOCTOLI_DEMO === '1' || env.NODE_ENV !== 'production';
}
