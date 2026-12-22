import { readFileSync } from 'fs';
import { describe, it, expect } from 'vitest';
import { BN254, Merkletree, InMemoryDB, verifyProof, str2Bytes } from '@iden3/js-merkletree';
import { Merklizer } from '../src/merklizer';
import { DEFAULT_HASHER } from '../src/poseidon';
import { MerklizationConstants } from '../src/constants';
import { BLS12381, BLS12381_HASHER } from '../src/bls12381';
import { cacheLoader } from './cache';
import { testDocument } from './data';
import { INLINE_DOC, INLINE_PATHS, snapshot } from './golden-util';

const must = <T>(v: T | undefined | null): T => {
  if (v === undefined || v === null) {
    throw new Error('expected a value');
  }
  return v;
};

const Q_BLS = BigInt(
  '52435875175126190479447740508185965837690552500527637822603658699938581184513'
);
const TD_PATHS = [
  'credentialSubject.1.birthCountry',
  'credentialSubject.0.givenName',
  'issuer',
  'identifier',
  'credentialSubject.1.birthDate',
  'credentialSubject.7.givenName'
];

// Produced by go-schema-processor merklize.WithCurve(BLS12381) over the same
// documents (go-schema-processor d3cc2b6, "Add BLS12-381 support"): an
// independent implementation, not this library.
const goVectors = JSON.parse(
  readFileSync(new URL('./golden/go-schema-processor.json', import.meta.url), 'utf8')
);
const opts = { hasher: BLS12381_HASHER, documentLoader: cacheLoader() };

describe('BLS12381 merklization', () => {
  it('exposes the BLS12-381 field', () => {
    expect(BLS12381_HASHER.prime()).toBe(Q_BLS);
    expect(BLS12381_HASHER.curve).toBe(BLS12381);
    expect(BLS12381.modulus).toBe(Q_BLS);
  });

  it('leaves the default hasher on BN254', () => {
    expect(DEFAULT_HASHER.curve).toBe(BN254);
    expect(DEFAULT_HASHER.prime()).toBe(MerklizationConstants.Q);
  });

  it('produces a root inside the BLS field that differs from BN254', async () => {
    const bls = await Merklizer.merklizeJSONLD(testDocument, opts);
    const bn = await Merklizer.merklizeJSONLD(testDocument, { documentLoader: cacheLoader() });
    const root = (await bls.root()).bigInt();
    expect(root).toBeGreaterThanOrEqual(0n);
    expect(root).toBeLessThan(Q_BLS);
    expect(root).not.toBe((await bn.root()).bigInt());
  });

  it('matches go-schema-processor roots and proofs (testDocument)', async () => {
    const got = await snapshot(testDocument, TD_PATHS, { hasher: BLS12381_HASHER });
    expect(got).toEqual(goVectors.testDocument_bls12381);
  }, 60000);

  it('matches go-schema-processor on an inline-context document, both curves', async () => {
    expect(await snapshot(INLINE_DOC, INLINE_PATHS, { hasher: BLS12381_HASHER })).toEqual(
      goVectors.inline_bls12381
    );
    expect(await snapshot(INLINE_DOC, INLINE_PATHS)).toEqual(goVectors.inline_bn254);
  });

  it('proofs verify over BLS and not over BN254', async () => {
    const mz = await Merklizer.merklizeJSONLD(testDocument, opts);
    const path = await mz.resolveDocPath('credentialSubject.1.birthCountry', opts);
    const { proof, value } = await mz.proof(path);
    const k = await path.mtEntry();
    const v = await must(value).mtEntry();
    const root = await mz.root();
    expect(await verifyProof(root, proof, k, v, BLS12381)).toBe(true);
    // BN254 either rejects the out-of-field BLS values or computes another root.
    expect(await verifyProof(root, proof, k, v).catch(() => false)).toBe(false);
  });

  it('hashes string values and path parts with the BLS sponge', async () => {
    const mz = await Merklizer.merklizeJSONLD(INLINE_DOC, opts);
    const path = await mz.resolveDocPath('name', opts);
    const { value } = await mz.proof(path);
    const want = await BLS12381_HASHER.hashBytes(str2Bytes('Alice'));
    expect(await must(value).mtEntry()).toBe(want);
    expect(want).not.toBe(await DEFAULT_HASHER.hashBytes(str2Bytes('Alice')));
    expect(want).toBeLessThan(Q_BLS);

    const partHash = await BLS12381_HASHER.hashBytes(str2Bytes('http://example.org/name'));
    expect(partHash).not.toBe(await DEFAULT_HASHER.hashBytes(str2Bytes('http://example.org/name')));
  });

  it('builds the merkle tree over the hasher curve', async () => {
    // Regression for the silent mismatch: leaves reduced mod Q_bls but nodes hashed over BN254.
    const mz = await Merklizer.merklizeJSONLD(INLINE_DOC, opts);
    expect(mz.hasher.curve).toBe(BLS12381);

    const rebuild = async (curve: typeof BN254): Promise<bigint> => {
      const mt = new Merkletree(new InMemoryDB(str2Bytes('')), true, 40, curve);
      for (const e of mz.entries.values()) {
        const { k, v } = await e.getKeyValueMTEntry();
        await mt.add(k, v);
      }
      return (await mt.root()).bigInt();
    };
    const root = (await mz.root()).bigInt();
    expect(root).toBe(await rebuild(BLS12381));
    // A tree built with the default BN254 curve over the same leaves would give another root.
    // (or rejects leaves that are not in the BN254 field).
    expect(await rebuild(BN254).catch(() => 'rejected')).not.toBe(root);
  });
});
