import { describe, expect, it } from 'vitest';

import { demoToolsEnabled } from '@/lib/domain/demo';

describe('demoToolsEnabled', () => {
  it('is on outside production builds', () => {
    expect(demoToolsEnabled({ NODE_ENV: 'development' })).toBe(true);
  });

  it('is off in a production build without the flag', () => {
    expect(demoToolsEnabled({ NODE_ENV: 'production' })).toBe(false);
    expect(demoToolsEnabled({ NODE_ENV: 'production', NEXT_PUBLIC_DOCTOLI_DEMO: '0' })).toBe(false);
  });

  it('is on in a production build when NEXT_PUBLIC_DOCTOLI_DEMO is 1', () => {
    expect(demoToolsEnabled({ NODE_ENV: 'production', NEXT_PUBLIC_DOCTOLI_DEMO: '1' })).toBe(true);
  });
});
