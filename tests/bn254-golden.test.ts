import { readFileSync } from 'fs';
import { describe, it, expect } from 'vitest';
import { snapshotAll } from './golden-util';

// Vectors captured from the library before BLS12-381 support was added. These
// roots are consensus-critical for existing credentials: they must never move.
describe('BN254 golden vectors', () => {
  it('roots and proofs are unchanged', async () => {
    const want = JSON.parse(readFileSync(new URL('./golden/bn254.json', import.meta.url), 'utf8'));
    expect(await snapshotAll()).toEqual(want);
  }, 120000);
});
