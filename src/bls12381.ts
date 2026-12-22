// BLS12-381 entry point. Kept out of src/index.ts on purpose: the BLS12-381
// Poseidon constants table is about 1.1 MB and must not reach consumers that
// only merklize over BN254. See scripts/check-dist.mjs.
import { poseidon } from '@iden3/js-crypto/bls12381';
import { BLS12381 } from '@iden3/js-merkletree/bls12381';
import { PoseidonHasher } from './poseidon';

export { BLS12381 };

/** Hasher for the BLS12-381 scalar field. */
export const BLS12381_HASHER = new PoseidonHasher(poseidon, BLS12381);
