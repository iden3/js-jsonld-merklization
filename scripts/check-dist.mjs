// Checks the built package the way a consumer loads it. Run after `npm run build`
// (it is not part of `npm test`, which must stay build-free).
//
// The package imports itself by name, so the `exports` map picks the files, the
// same as for an installed copy. For esm and cjs it merklizes one self-contained
// document on both curves, through the root and the bls12381 entry points, and
// compares every root with the vectors in tests/golden (BN254 from this library
// before BLS12-381 support, BLS12-381 from go-schema-processor).
//
// It then checks that the BLS12-381 Poseidon constants, a table of about 1.1 MB,
// stayed out of the root bundles. No test would notice a leak: everything would
// still hash correctly, just much heavier for consumers that only use BN254.
//
// Two ways in, so two checks. The esm and cjs bundles keep their dependencies
// external, so a leak shows up as an import of a bls12381 subpath. The umd
// bundles inline their dependencies, so a leak shows up as the table itself.
// BLS_MARKER is one round constant of that table, absent from the BN254 tables.
// dist/browser/umd/bls12381.global.js is the positive control: if the marker
// stops matching, that assertion fails instead of the check passing on a string
// nothing holds. The BLS12-381 scalar field order is checked the same way.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { exit, stderr, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
const readJSON = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const golden = await readJSON('../tests/golden/go-schema-processor.json');
const inline = await readJSON('../tests/golden/inline-doc.json');

const DOC = JSON.stringify(inline.doc);
const failures = [];

const rootOf = async (Merklizer, opts) => {
  const mz = await Merklizer.merklizeJSONLD(DOC, opts);
  return (await mz.mt.root()).bigInt().toString(10);
};

const checkBuild = async (label, files, root, bls) => {
  stdout.write(`${label}: ${files.join(', ')}\n`);
  const want = { bn254: golden.inline_bn254.root, bls12381: golden.inline_bls12381.root };
  const got = {
    bn254: await rootOf(root.Merklizer, {}),
    bls12381: await rootOf(root.Merklizer, { hasher: bls.BLS12381_HASHER })
  };
  for (const name of Object.keys(want)) {
    if (got[name] !== want[name]) {
      failures.push(`${label} ${name} root: got ${got[name]}, want ${want[name]}`);
    }
  }
  if (bls.BLS12381_HASHER.curve?.name !== 'bls12381') {
    failures.push(`${label}: BLS12381_HASHER has curve ${bls.BLS12381_HASHER.curve?.name}`);
  }
  stdout.write(`${label}: bn254 ${got.bn254}\n${label}: bls12381 ${got.bls12381}\n`);
};

const require = createRequire(import.meta.url);
const ENTRIES = ['@iden3/js-jsonld-merklization', '@iden3/js-jsonld-merklization/bls12381'];
const rel = (path) => path.slice(path.indexOf('dist/'));

await checkBuild(
  'esm',
  ENTRIES.map((id) => rel(fileURLToPath(import.meta.resolve(id)))),
  await import(ENTRIES[0]),
  await import(ENTRIES[1])
);
await checkBuild(
  'cjs',
  ENTRIES.map((id) => rel(require.resolve(id))),
  require(ENTRIES[0]),
  require(ENTRIES[1])
);

const BLS_MARKER = '19257038036680949359750312669786877991949435402254120286184196891950884077233';
const BLS_Q_DEC = '52435875175126190479447740508185965837690552500527637822603658699938581184513';
const BLS_Q_HEX = '73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001';
const BLS_SUBPATHS = ['@iden3/js-crypto/bls12381', '@iden3/js-merkletree/bls12381'];
const CONTROL_BUNDLE = 'dist/browser/umd/bls12381.global.js';
const ROOT_BUNDLES = [
  'dist/node/esm/index.js',
  'dist/node/cjs/index.cjs',
  'dist/browser/esm/index.js',
  'dist/browser/umd/index.global.js'
];
const BLS_BUNDLES = [
  'dist/node/esm/bls12381.js',
  'dist/node/cjs/bls12381.cjs',
  'dist/browser/esm/bls12381.js'
];

const checkBundles = async () => {
  const before = failures.length;
  const control = await readFile(CONTROL_BUNDLE, 'utf8');
  if (!control.includes(BLS_MARKER)) {
    failures.push(
      `bundles: BLS_MARKER is missing from ${CONTROL_BUNDLE}, so it no longer identifies the constants table`
    );
  }
  if (!control.includes(BLS_Q_DEC) && !control.toLowerCase().includes(BLS_Q_HEX)) {
    failures.push(
      `bundles: the BLS12-381 order is missing from ${CONTROL_BUNDLE}, so the order check proves nothing`
    );
  }

  for (const file of ROOT_BUNDLES) {
    const source = (await readFile(file, 'utf8')).toLowerCase();
    if (source.includes(BLS_MARKER)) {
      failures.push(`bundles: ${file} contains the BLS12-381 Poseidon constants`);
    }
    if (source.includes(BLS_Q_DEC) || source.includes(BLS_Q_HEX)) {
      failures.push(`bundles: ${file} contains the BLS12-381 scalar field order`);
    }
    for (const sub of BLS_SUBPATHS) {
      if (source.includes(sub)) failures.push(`bundles: ${file} imports ${sub}`);
    }
  }
  for (const file of BLS_BUNDLES) {
    const source = await readFile(file, 'utf8');
    if (!BLS_SUBPATHS.every((sub) => source.includes(sub))) {
      failures.push(`bundles: ${file} should import ${BLS_SUBPATHS.join(' and ')}`);
    }
  }
  if (failures.length === before) {
    stdout.write(
      `bundles: ${ROOT_BUNDLES.length} root bundles free of BLS12-381 constants, ${BLS_BUNDLES.length} bls12381 bundles import them, ${CONTROL_BUNDLE} holds them\n`
    );
  }
};

await checkBundles();

if (failures.length > 0) {
  stderr.write(`${failures.join('\n')}\n`);
  exit(1);
}
stdout.write('dist ok\n');
