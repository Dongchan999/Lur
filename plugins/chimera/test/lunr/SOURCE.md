# Where these tests came from

The 18 `*_test.js` files and `fixtures/stemming_vocab.json` are Lunr 2.3.9's own tests, copied
unchanged (byte for byte; ORIGINS.md lists each file's SHA-256) from the `test/` folder of the npm
package https://registry.npmjs.org/lunr/-/lunr-2.3.9.tgz
(sha512-zTU3DaZaF3Rt9rhN3uBMGQD3dD2/vFQqnvZCDv4dl5iOzq2IZQqTxu90r4E5J+nP70J3ilqVCrbho2eWaeW8Ow==).

MIT License, Copyright (C) 2013 by Oliver Nightingale; the whole license text is in
`../../licenses/lunr.LICENSE`. `../lunr-runner.js` is Lur's own and stands in for mocha and chai.
