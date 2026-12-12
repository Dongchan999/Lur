# Origins: everything in Lur that Lur did not write itself

[한국어 요약](#한국어-요약)

This is the one full list. For each piece: where it came from (the exact address and its
checksum), who holds the copyright, under which license, which files, and what was changed.
The license texts are kept whole in the repository and inside both editions (Full and Core,
.cmd and source zip). Every ported file starts with a comment that names its source and license.
`lur_plugins` (for the AI app) and `node bin/lur-cli.js plugins` (for the person) show the same
origins from each plugin's `plugin.json`.

What *unverified* means here: the fact is written as a source stated it, but it was not checked
against the source of truth (for example a git commit that a package records, but the GitHub
repository could not be read from where Lur was built).

Checksums are SHA-256 of the file unless the column says otherwise. `plugins/chimera/test/run.js`
checks every Lur-side checksum in section 1 against the files as shipped, and that every file in
`hearts/`, `licenses/` and `test/lunr/` is listed here.

## 1. Code from other projects (`plugins/chimera`, 0.0.6)

### Lunr 2.3.9

| | |
|---|---|
| Project | Lunr, full-text search for the browser and Node (https://lunrjs.com) |
| Copyright | "Copyright (C) 2013 by Oliver Nightingale" (the package's LICENSE); "Copyright (C) 2020 Oliver Nightingale" (the banner at the top of `lunr.js`) |
| License | MIT. Whole text: `plugins/chimera/licenses/lunr.LICENSE` (identical to the package's `LICENSE`) |
| Taken from | npm package `lunr@2.3.9`, https://registry.npmjs.org/lunr/-/lunr-2.3.9.tgz, published 2020-08-19T20:30:07Z (npm registry) |
| Package checksum | sha1 `18b123142832337dd6e964df1a5a7707b25d35e1`; integrity `sha512-zTU3DaZaF3Rt9rhN3uBMGQD3dD2/vFQqnvZCDv4dl5iOzq2IZQqTxu90r4E5J+nP70J3ilqVCrbho2eWaeW8Ow==` (both match the tarball that was downloaded) |
| Git | `aa5a878f62a6bba1e8e5b95714899e17e8150b38` in https://github.com/olivernn/lunr.js, as the package's `gitHead` records it *(unverified: GitHub not read)* |
| What was taken | The whole library as built into `lunr.js` (tokenizer, pipeline, stop words, Porter stemmer, inverted index with BM25, TokenSet for typo and wildcard search, query parser), its 18 test files and the stemming vocabulary |

### fuzzaldrin 2.1.0 (Atom)

| | |
|---|---|
| Project | fuzzaldrin, the fuzzy filtering and string scoring used by GitHub's Atom editor (http://atom.github.io/fuzzaldrin) |
| Copyright | "Copyright (c) 2009-2011 Joshaven Potter" and "Copyright (c) 2013 GitHub Inc." (the package's LICENSE.md) |
| License | MIT. Whole text: `plugins/chimera/licenses/fuzzaldrin.LICENSE.md` (identical to the package's `LICENSE.md`) |
| Taken from | npm package `fuzzaldrin@2.1.0`, https://registry.npmjs.org/fuzzaldrin/-/fuzzaldrin-2.1.0.tgz, published 2014-09-03T16:43:01Z (npm registry) |
| Package checksum | sha1 `90204c3e2fdaa6941bb28d16645d418063a90e9b`; integrity `sha512-zgllBYwfHR5P3CncJiGbGVPpa3iFYW1yuPaIv8DiTVRrcg5/6uETNL5zvIoKflG1aifXVUZTlIroDehw4WygGA==` (both match the tarball that was downloaded) |
| Git | The package records no commit. Repository as the package names it: https://github.com/atom/fuzzaldrin *(unverified: GitHub not read)* |
| What was taken | The compiled JavaScript in `lib/` (fuzzy filter, path-aware score, match positions). Its tests are CoffeeScript and not in the package, so none were taken |

### File by file

"Package file" is the path inside the tarball. A Lur file with a head comment has a different
checksum from the package file even where the code is the same; `plugins/chimera/PORT-CHANGES.diff`
shows every changed line (made with `diff -u`, head comments left out).

| Lur file | Package file | Package SHA-256 | Lur SHA-256 | Changed |
|---|---|---|---|---|
| `plugins/chimera/hearts/lunr.js` | `package/lunr.js` | `9431726f05c0eae2a6e54dc197709422869f25cad44f2430d2fb7ddae80cc717` | `4f4deaf9c14c89478effbf01008cbbe2900495be96ae7f0e5ab163a59984b877` | Head comment added; `lunr.utils.warn` does nothing; the UMD wrapper at the end is replaced by `module.exports = lunr` |
| `plugins/chimera/hearts/fuzzaldrin/index.js` | `package/lib/fuzzaldrin.js` | `9304218f783feb544f8095e24898716bc6366250ba5f09803af46205b653500b` | `6e8517ad96b7f12d096e6c5b5414d776875214830dbd15e0f043b3ee5cfcb0df` | Head comment added; `PathSeparator = '/'` instead of `require('path').sep` |
| `plugins/chimera/hearts/fuzzaldrin/filter.js` | `package/lib/filter.js` | `b031b26a5058dfe35ec2723d35d34a0692913c28a0e4b7422721a839ee93d5d2` | `8e2b1405d1ac718ad878ffb2e2d6eed2dde15cbdccc3b81684c19935549ec492` | Head comment added only |
| `plugins/chimera/hearts/fuzzaldrin/matcher.js` | `package/lib/matcher.js` | `658ed312ae34463410df4341bd5b1b0af3be31313c3f85ba2f0d6075b742e607` | `2adf40d1dad0f2ebcee12d957b7a97b18d52c57f20f52246e684325c43b903de` | Head comment added; `PathSeparator = '/'` |
| `plugins/chimera/hearts/fuzzaldrin/scorer.js` | `package/lib/scorer.js` | `af8bab0a1d7e5259347b25f1af67f229fb67496948c30c57d740724681223a0d` | `3bd3adb549fd0ef053d02b75a2f50cc4185897b1e0eed1985a6f6a078ab4b175` | Head comment added; `PathSeparator = '/'` |
| `plugins/chimera/licenses/lunr.LICENSE` | `package/LICENSE` | `ae33f5a0d538cd93de1136a052ffa734b59d6b28e7cfc19e03de1d8b5d9f40ea` | `ae33f5a0d538cd93de1136a052ffa734b59d6b28e7cfc19e03de1d8b5d9f40ea` | None (whole license text) |
| `plugins/chimera/licenses/fuzzaldrin.LICENSE.md` | `package/LICENSE.md` | `0e1867a98946ba495327b73be50bd4953c76c2368d8eb222e757f53676994253` | `0e1867a98946ba495327b73be50bd4953c76c2368d8eb222e757f53676994253` | None (whole license text) |
| `plugins/chimera/test/lunr/builder_test.js` | `package/test/builder_test.js` | `ca1782d817cf9817aba95f825d58aeb876235620a01d48ef63d555ee52b4d0dd` | `ca1782d817cf9817aba95f825d58aeb876235620a01d48ef63d555ee52b4d0dd` | None |
| `plugins/chimera/test/lunr/field_ref_test.js` | `package/test/field_ref_test.js` | `ee16729f3bbeb73e130284d688d3064b7ef2fd3234b49c462c8ac8140a5b4eb6` | `ee16729f3bbeb73e130284d688d3064b7ef2fd3234b49c462c8ac8140a5b4eb6` | None |
| `plugins/chimera/test/lunr/match_data_test.js` | `package/test/match_data_test.js` | `f191e58bdb6080e49b1d52955bf4d1c3421cf1f831a64eccf40e909fc7daa118` | `f191e58bdb6080e49b1d52955bf4d1c3421cf1f831a64eccf40e909fc7daa118` | None |
| `plugins/chimera/test/lunr/pipeline_test.js` | `package/test/pipeline_test.js` | `ed9dbdf652ea3c5594b1291d9fc7f180ffd6919661787f9ab20e0bba686443a8` | `ed9dbdf652ea3c5594b1291d9fc7f180ffd6919661787f9ab20e0bba686443a8` | None |
| `plugins/chimera/test/lunr/query_lexer_test.js` | `package/test/query_lexer_test.js` | `57d659c7cd55f4a098e0a833e9f2870d4c1e34fcc17599e857a939a9ce2633b6` | `57d659c7cd55f4a098e0a833e9f2870d4c1e34fcc17599e857a939a9ce2633b6` | None |
| `plugins/chimera/test/lunr/query_parser_test.js` | `package/test/query_parser_test.js` | `12d201b07143cee1b6f71f9b9f9d5f0f9a1d749a67a59f25f560bf0a7440e85f` | `12d201b07143cee1b6f71f9b9f9d5f0f9a1d749a67a59f25f560bf0a7440e85f` | None |
| `plugins/chimera/test/lunr/query_test.js` | `package/test/query_test.js` | `2c663a1d439496abf5a5ca85b2d3bd513ef7f67fc8795c131dd04d433e39ca00` | `2c663a1d439496abf5a5ca85b2d3bd513ef7f67fc8795c131dd04d433e39ca00` | None |
| `plugins/chimera/test/lunr/search_test.js` | `package/test/search_test.js` | `4e5f1595dba0844e0dbd42757b1594a107e3233f43a12dd66425365b0962555a` | `4e5f1595dba0844e0dbd42757b1594a107e3233f43a12dd66425365b0962555a` | None |
| `plugins/chimera/test/lunr/serialization_test.js` | `package/test/serialization_test.js` | `2b326ee4342e2e77e10845c301149f830cf424fba99268b63e31fd4a7d8d3d03` | `2b326ee4342e2e77e10845c301149f830cf424fba99268b63e31fd4a7d8d3d03` | None |
| `plugins/chimera/test/lunr/set_test.js` | `package/test/set_test.js` | `6d46d11206edba7bcf13cd83082bf2479bf132bf984c386563f2bf0a4af212fb` | `6d46d11206edba7bcf13cd83082bf2479bf132bf984c386563f2bf0a4af212fb` | None |
| `plugins/chimera/test/lunr/stemmer_test.js` | `package/test/stemmer_test.js` | `23eee388662591fe0f1e32781b24ee06863823a9005cf6a1b4198bb0ab1d4f25` | `23eee388662591fe0f1e32781b24ee06863823a9005cf6a1b4198bb0ab1d4f25` | None |
| `plugins/chimera/test/lunr/stop_word_filter_test.js` | `package/test/stop_word_filter_test.js` | `8f88f4d75c2f549d8c5d84ac55f9534523e3136ece9aff714ecd98080765b816` | `8f88f4d75c2f549d8c5d84ac55f9534523e3136ece9aff714ecd98080765b816` | None |
| `plugins/chimera/test/lunr/token_set_test.js` | `package/test/token_set_test.js` | `ee451440981d670da82606f3759e76ec52c0f1b2c903b648e514f5f9cd41eccb` | `ee451440981d670da82606f3759e76ec52c0f1b2c903b648e514f5f9cd41eccb` | None |
| `plugins/chimera/test/lunr/token_test.js` | `package/test/token_test.js` | `4bc78f81b38e496ec8ddb3b89a74902bbff697e536ee25f7d961d7d93837c17e` | `4bc78f81b38e496ec8ddb3b89a74902bbff697e536ee25f7d961d7d93837c17e` | None |
| `plugins/chimera/test/lunr/tokenizer_test.js` | `package/test/tokenizer_test.js` | `91861d9ecd1c0235278e8274824be78a6e392e379c297d60ea030f6d11cc6704` | `91861d9ecd1c0235278e8274824be78a6e392e379c297d60ea030f6d11cc6704` | None |
| `plugins/chimera/test/lunr/trimmer_test.js` | `package/test/trimmer_test.js` | `78d05d88b1d3992040fd1af98fc639f3c40c12c5f251fe654311aeceff57cf0e` | `78d05d88b1d3992040fd1af98fc639f3c40c12c5f251fe654311aeceff57cf0e` | None |
| `plugins/chimera/test/lunr/utils_test.js` | `package/test/utils_test.js` | `4b7ac493809b87b4aabd3c5ea9eaf5c47a24034c2a335e2fa5e044a3268f73a6` | `4b7ac493809b87b4aabd3c5ea9eaf5c47a24034c2a335e2fa5e044a3268f73a6` | None |
| `plugins/chimera/test/lunr/vector_test.js` | `package/test/vector_test.js` | `16200270d4752bb784beb9ba5999e8c3763c004242262ac7fba233898775fb82` | `16200270d4752bb784beb9ba5999e8c3763c004242262ac7fba233898775fb82` | None |
| `plugins/chimera/test/lunr/fixtures/stemming_vocab.json` | `package/test/fixtures/stemming_vocab.json` | `412dabde8579644d04bec726996623dd466d56c329723fda6f2eff554ec3a0a9` | `412dabde8579644d04bec726996623dd466d56c329723fda6f2eff554ec3a0a9` | None |

### Made by Lur from the originals

| Lur file | What it is |
|---|---|
| `plugins/chimera/test/fuzzaldrin-expected.json` (SHA-256 `f5864578e985946529450d31afbadf1900c89f6a4dfc54df828913e834d9331c`) | The answers of the untouched fuzzaldrin 2.1.0 for 53 paths × 54 queries, recorded by `test/make-fuzzaldrin-expected.js` (Linux, Node 22). Data produced by fuzzaldrin's code, under the same MIT license |
| `plugins/chimera/test/lunr-runner.js` | Lur's own: stands in for mocha and chai so Lunr's tests run without packages |
| `plugins/chimera/index.js` | Lur's own tissue that joins the two hearts |

### How "the same answers" was checked

- **Lunr:** its own 18 test files (487 tests) pass on `hearts/lunr.js`. The same runner gives the same count on the untouched `lunr.js`, and a deliberately broken stemmer made 17 of them fail, so the runner does catch faults.
- **fuzzaldrin:** the copy is checked against all 5,832 recorded answers of the original (filter order, `maxResults`, every score, every match position).

## 2. Lur's own family: UACA 0.0.2 and Urtzi MCP 0.9.4

Lur is the same project as UACA (renamed in 0.0.5) and is licensed under Apache 2.0 (`LICENSE`,
`NOTICE`). It is not third-party code, but where it came from is listed here too.

| | |
|---|---|
| UACA 0.0.2 | `UACA-Desktop-0.0.2.cmd`, given by the author, Dongchan Shin, on 2026-12-12; SHA-256 `1438f0ab995bfedd70170c2eef4028c8704afac2ba926715642d4d68b53d2321`. Its NOTICE: Apache 2.0, "Copyright 2026 Dongchan Shin and UACA contributors", development began 2026-12-02 |
| Urtzi MCP 0.9.4 | UACA 0.0.2's NOTICE says it is "Derived from Urtzi MCP 0.9.4 (https://github.com/Dongchan999/Urtzi), whose development began on November 25, 2026". Which files came from Urtzi, and at which commit, is not recorded in UACA 0.0.2 *(unverified: the Urtzi repository was not read)*. The `urtzi_` tool names, `urtzi://` addresses and `urtzi.*` schemas in the document plugin come from it |
| Built with | Anthropic's Claude wrote much of the code from 0.0.2 on, with the author setting the direction (NOTICE) |

These Lur files are byte for byte the same as a file in UACA 0.0.2 (left: Lur, right: UACA 0.0.2).
Every other file was written or changed from 0.0.3 on; CHANGELOG.md says what changed in each version.

| Lur file | UACA 0.0.2 file |
|---|---|
| `LICENSE` | `LICENSE` |
| `Lur-Test.cmd` | `UACA-Test.cmd` |
| `kernel/registry.js` | `kernel/registry.js` |
| `plugins/document/core/address.js` | `core/address.js` |
| `plugins/document/core/errors.js` | `core/errors.js` |
| `plugins/document/core/index.js` | `core/index.js` |
| `plugins/document/core/measure.js` | `core/measure.js` |
| `plugins/document/core/provenance.js` | `core/provenance.js` |
| `plugins/document/core/review.js` | `core/review.js` |
| `plugins/document/core/zip.js` | `core/zip.js` |
| `plugins/document/engine/file-kind.js` | `engine/file-kind.js` |
| `plugins/document/engine/font-metrics.js` | `engine/font-metrics.js` |
| `plugins/document/engine/hwpx-reader.js` | `engine/hwpx-reader.js` |
| `plugins/document/engine/inspect.js` | `engine/inspect.js` |
| `plugins/document/engine/memory-board.js` | `engine/memory-board.js` |
| `plugins/document/engine/planner.js` | `engine/planner.js` |
| `plugins/document/engine/reader-worker.js` | `engine/reader-worker.js` |
| `plugins/document/engine/sheet-reader.js` | `engine/sheet-reader.js` |
| `plugins/document/engine/urtzi-chart.js` | `engine/urtzi-chart.js` |
| `plugins/document/engine/urtzi-engine.js` | `engine/urtzi-engine.js` |
| `plugins/document/engine/web-page.js` | `engine/web-page.js` |
| `plugins/document/lib/memory.js` | `lib/memory.js` |
| `plugins/document/lib/plan.js` | `lib/plan.js` |
| `plugins/document/lib/snapshot.js` | `lib/snapshot.js` |
| `plugins/document/test/zip-writer.js` | `test/zip-writer.js` |
| `test/zip-writer.js` | `test/zip-writer.js` |
| `tools/test-view/desktop-reader.js` | `tools/test-view/desktop-reader.js` |

## 3. Pictures (`assets/`, Full edition and repository only)

| File | SHA-256 | Where it came from |
|---|---|---|
| `assets/lur-logo.png` | `ea76066b16baddc035bc18d3765a4a4f6e9fc17258ac720dca944aa49ebc8623` | The chimera mole (horns, bat wings, a goat and a snake, with LUR), given by the author on 2026-12-12 as the Lur logo (1024 × 1024, transparent). Same pixels as the picture given. Who or what made it is not recorded here *(unverified)*. The bottom-right corner has a small four-pointed sparkle; such a mark is often left by AI picture tools, so it may have been made with one *(unverified)*. Lur kept the picture as given, mark included |
| `assets/lur-mascot.png` | `be7c02ec444c46dc99c01f260e1bfff5857f6b5d9d1c1d335c6d20b68c7291ed` | Cut by Lur from `lur-logo.png`: the drawing without the text and the corner mark (box 167,148 to 857,643), centred on a transparent square padded ×1.08, 256 × 256 |
| `assets/lur-head-64.png` | `40e8c137334d3b681c46b4a261c17c6f1a3d3d78911024897f186b007057a2e7` | The same square as `lur-mascot.png`, at 64 × 64 |
| `assets/earlier/lur-sprout-logo.png` | `004a7857533a2a4e835c46eeea5d5b94a9ac74cc83c56741e6aec3692b17b028` | The Lur logo of 0.0.5 (the mole with a sprout), given by the author on 2026-12-12 (1024 × 1024). Same pixels as the picture given; the file was saved again, so its bytes differ. Who drew it is not recorded here *(unverified)*. Kept as earlier art |
| `assets/earlier/lur-sprout-mascot.png` | `258c42e683119ef60718ca37fb6f5c848dfd2baaad459f7ac3ce57ae05c0decd` | Cut by Lur from the sprout logo in 0.0.5 (box 263,148 to 761,643, padded ×1.08, 256 × 256) |
| `assets/earlier/lur-sprout-head-64.png` | `ca70078972e1918576749ad098619bf3876ea50283d10287ecb0ed83805fc800` | Made by Lur from the sprout logo in 0.0.5 (64 × 64) |

The pictures are not under Apache 2.0 (NOTICE).

## 4. Facts used, no code taken

The candidate table in [docs/CHIMERA.md](docs/CHIMERA.md) rests on these, read on 2026-12-12:

- npm registry (license field, release dates, checksums): https://registry.npmjs.org/lunr, https://registry.npmjs.org/fuzzaldrin, and the same address for tern, typeahead.js, sizzle, showdown, fuzzaldrin-plus, jshint, q, zepto, esprima, uglify-js, request
- License files read inside the npm tarballs of lunr, fuzzaldrin, fuzzaldrin-plus, tern, typeahead.js, sizzle and showdown (downloaded to look, nothing else taken from the last five)
- Atom archived on 2022-12-15: GitHub blog, "Sunsetting Atom" (2022-06-08), https://github.blog/news-insights/product-news/sunsetting-atom/
- Lunr called abandoned: Hugo forum, "RE. Hugo search tools - Lunrjs appears abandoned" (2026-04-18), https://discourse.gohugo.io/t/re-hugo-search-tools-lunrjs-appears-abandoned/57022
- Brackets support ended 2021-09-01, repository archived, MIT: Wikipedia, https://en.wikipedia.org/wiki/Brackets_(text_editor)
- Lines marked *(from memory)* in CHIMERA.md were not checked against any source

## 5. Tools used to build, not shipped

Node.js 22 (tests and the checks above) and Python 3 (packing the .cmd files) on Linux. Lur ships
no packages; nothing in it was installed from a package manager.

## 한국어 요약

이 파일이 Lur가 직접 쓰지 않은 것의 전체 목록입니다.

- **다른 프로젝트 코드 (chimera 플러그인):** Lunr 2.3.9(© Oliver Nightingale, MIT)와 Atom의 fuzzaldrin 2.1.0(© Joshaven Potter, GitHub Inc., MIT). npm에서 받은 정확한 주소와 체크섬, 파일마다 원본과 Lur 쪽 SHA-256, 바꾼 줄(`PORT-CHANGES.diff`)을 적었습니다. 라이선스 전문은 `plugins/chimera/licenses/`에 그대로 있고 Full·Core 두 판 모두에 들어갑니다.
- **Lur 자신의 뿌리:** UACA 0.0.2(작성자가 준 .cmd, 체크섬 적음)와 Urtzi MCP 0.9.4. Urtzi에서 어떤 파일이 왔는지는 0.0.2에 기록이 없어 *미확인*으로 두었습니다.
- **그림:** 새 로고(키메라 두더지)와 예전 로고(새싹 두더지)는 작성자가 준 그림입니다. 누가 어떻게 만들었는지는 *미확인*이고, 새 로고 오른쪽 아래의 작은 반짝이 표시는 AI 그림 도구가 남기는 표시일 수 있어 그대로 두고 적어 두었습니다. 마스코트와 머리 그림은 로고에서 잘라 만들었습니다.
- **사실의 출처:** 퇴역·라이선스 판단에 쓴 페이지 주소를 4절에 적었습니다.
- GitHub 저장소는 여기서 읽을 수 없어서, 패키지가 기록한 git 커밋은 *미확인*입니다.
