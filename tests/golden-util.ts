import inlineDoc from './golden/inline-doc.json';
import { Merklizer } from '../src/merklizer';
import { cacheLoader } from './cache';
import { Options } from '../src/types/types';
import {
  testDocument,
  doc1,
  arr_test,
  multigraphDoc,
  nestedFieldDocument,
  docWithDouble
} from './data';

export const GOLDEN_DOCS: Record<string, { doc: string; paths: string[] }> = {
  testDocument: {
    doc: testDocument,
    paths: [
      'credentialSubject.1.birthCountry',
      'credentialSubject.0.givenName',
      'issuer',
      'identifier',
      'credentialSubject.1.birthDate',
      'credentialSubject.7.givenName'
    ]
  },
  doc1: { doc: doc1, paths: [] },
  arr_test: { doc: arr_test, paths: [] },
  multigraphDoc: { doc: multigraphDoc, paths: [] },
  nestedFieldDocument: { doc: nestedFieldDocument, paths: [] },
  docWithDouble: { doc: docWithDouble, paths: [] }
};

export type GoldenProof = {
  existence: boolean;
  key: string;
  value: string | null;
  siblings: string[];
  nodeAux: { key: string; value: string } | null;
};
export type GoldenEntry = { root: string; proofs: Record<string, GoldenProof> };

export const snapshot = async (
  doc: string,
  paths: string[],
  opts: Options = {}
): Promise<GoldenEntry> => {
  const o = { ...opts, documentLoader: cacheLoader() };
  const mz = await Merklizer.merklizeJSONLD(doc, o);
  const proofs: Record<string, GoldenProof> = {};
  for (const p of paths) {
    const path = await mz.resolveDocPath(p, { ...opts, documentLoader: cacheLoader() });
    const { proof, value } = await mz.proof(path);
    proofs[p] = {
      existence: proof.existence,
      key: (await path.mtEntry()).toString(),
      value: value ? (await value.mtEntry()).toString() : null,
      siblings: proof.siblings.map((s) => s.bigInt().toString()),
      nodeAux: proof.nodeAux
        ? {
            key: proof.nodeAux.key.bigInt().toString(),
            value: proof.nodeAux.value.bigInt().toString()
          }
        : null
    };
  }
  return { root: (await mz.root()).bigInt().toString(), proofs };
};

export const snapshotAll = async (opts: Options = {}): Promise<Record<string, GoldenEntry>> => {
  const out: Record<string, GoldenEntry> = {};
  for (const [name, { doc, paths }] of Object.entries(GOLDEN_DOCS)) {
    out[name] = await snapshot(doc, paths, opts);
  }
  return out;
};

// Self-contained document (inline context, no network), shared with
// scripts/check-dist.mjs. The same document was merklized with
// go-schema-processor (merklize.WithCurve) to produce
// tests/golden/go-schema-processor.json.
export const INLINE_DOC = JSON.stringify(inlineDoc.doc);
export const INLINE_PATHS: string[] = inlineDoc.paths;
