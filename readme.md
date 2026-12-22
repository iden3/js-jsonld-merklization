# JS-JSONLD-MERKLIZATION

*@iden3/js-jsonld-merklization* is a library for merklizing JSON-LD documents in JavaScript. Merklization is a process that creates a Merkle tree of a JSON-LD document, which allows for efficient verification of data integrity and authenticity.

This library uses jsonld.js to serialize JSON-LD documents into a canonical form, which is then hashed using Poseidon hash. The resulting hashes are combined into a Merkle tree, which can be used to verify the integrity of the original JSON-LD document.

## Installation

To use this library, you can install it via npm:

```bash
npm install @iden3/js-jsonld-merklization
```

Alternatively, you can include it in your project via a CDN:

```html
<script src="dist/umd/index.js"></script>
```

## Usage

Here is an example of how to use this library:

```javascript
import { Merklizer } from '@iden3/js-jsonld-merklization';

const mz = await Merklizer.merklizeJSONLD(multigraphDoc);

const path = await Path.fromDocument(null, multigraphDoc, 'verifiableCredential.birthday');
```

### BLS12-381

Documents are merklized over BN254 by default. To merklize over BLS12-381, pass the
hasher from the `bls12381` entry point:

```javascript
import { Merklizer } from '@iden3/js-jsonld-merklization';
import { BLS12381_HASHER, BLS12381 } from '@iden3/js-jsonld-merklization/bls12381';

const mz = await Merklizer.merklizeJSONLD(doc, { hasher: BLS12381_HASHER });
// verify proofs with the same curve: verifyProof(root, proof, k, v, BLS12381)
```

The hasher carries its curve, and the Merkle tree is built over it. A custom `Hasher` can
set `curve` for the same effect; without it the tree uses BN254. The BLS12-381 Poseidon
constants (about 1.1 MB) are only loaded by the `bls12381` entry point. `npm run build`
followed by `npm run test:dist` checks that they stay out of the root bundles.

## Contributing

Contributions to this library are welcome! If you find a bug or have a feature request, please open an issue or submit a pull request.

## License

js-jsonld-merklization is part of the iden3 project copyright 2024 0kims association

This project is licensed under either of

- [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0) ([`LICENSE-APACHE`](LICENSE-APACHE))
- [MIT license](https://opensource.org/licenses/MIT) ([`LICENSE-MIT`](LICENSE-MIT))

at your option.
