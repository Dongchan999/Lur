# Chimera: hearts from retired engines

[한국어 요약](#한국어-요약)

Lur's idea of a chimera: take the living heart of a retired project that was once the usual choice, move it into a Lur plugin unchanged where possible, and join hearts from several projects with a little of Lur's own tissue, so that one MCP tool does what none of them did alone.

**What counts as a candidate** (the person's three tests): (a) retired as far as possible: archived, sunset or no release for years; (b) MIT license, checked in the license file itself; (c) once the usual choice for its job.

**How a heart is taken:** only the heart, ES2017 with no dependencies; the original copyright and license kept in the file head and in `licenses/`; a line in [ORIGINS.md](../ORIGINS.md) for where, which version and what changed; the original project's own tests (or the original's recorded answers) run against the copy.

## Candidates (checked on 2026-12-12)

How things were checked: license from the LICENSE file inside the npm package (read here), last release from the npm registry, retirement from the sources named. GitHub repositories could not be read from where this was built, so "archived" is taken from the announcements named, not from GitHub itself. Anything marked *(from memory)* was not checked. The pages behind each claim, with their addresses, are listed in [ORIGINS.md, section 4](../ORIGINS.md#4-facts-used-no-code-taken):

- Atom archived on 2022-12-15: [GitHub blog, "Sunsetting Atom"](https://github.blog/news-insights/product-news/sunsetting-atom/)
- Lunr called abandoned: [Hugo forum, 2026-04-18](https://discourse.gohugo.io/t/re-hugo-search-tools-lunrjs-appears-abandoned/57022)
- Brackets support ended, archived, MIT: [Wikipedia](https://en.wikipedia.org/wiki/Brackets_(text_editor))
- Releases, licenses and deprecation notices: the npm registry, `https://registry.npmjs.org/<name>`

| Project | Retired | License | Once the usual choice | The heart | As an MCP tool | Status |
|---|---|---|---|---|---|---|
| **Lunr** 2.3.9 | Last release 2020-08-19 (npm); called abandoned on the Hugo forum | MIT (LICENSE in the package) | Search of MkDocs, GitBook (plugin-lunr) and Antora sites | Inverted index, BM25, Porter stemmer, typo and wildcard search | Search inside a folder's text files | **Taken, 0.0.6** |
| **fuzzaldrin** 2.1.0 (Atom) | Last release 2014-09-03 (npm); the Atom organization was archived on 2022-12-15 (GitHub blog) | MIT (LICENSE.md in the package) | Fuzzy finding in the Atom editor *(its use in Atom's fuzzy finder from memory)* | Path-aware fuzzy scoring and match positions | Find a file from a few letters of its name | **Taken, 0.0.6** |
| **Tern** 0.24.3 | Last release 2019-12-27 (npm, ternjs.net) | MIT (LICENSE in the package) | Code intelligence for JavaScript in editors; Brackets shipped it (its npm package holds `thirdparty/tern`) | Type inference, definitions, references | "Where is this function used?" | Next candidate. Depends on acorn, which is alive (not retired); lib is 184 KB |
| **typeahead.js** 0.11.1 (Twitter) | Last release 2015-04-27 (npm) | MIT (LICENSE in the package) | Autocomplete of the Bootstrap 3 era *(from memory)* | Bloodhound: prefix tokens, remote and local suggestions | Suggest names or terms as one types | Candidate |
| **Sizzle** 2.3.10 | Last release 2023-02-14 (npm); jQuery 4 no longer uses it *(from memory)* | MIT, with exceptions listed in its LICENSE.txt | jQuery's CSS selector engine | CSS selector parsing and matching | Pick parts of an HTML page by selector (needs a DOM) | Candidate; read the exceptions first |
| **Showdown** 2.1.0 | Last release 2022-04-21 (npm); retirement not confirmed | MIT (LICENSE in the package) | Markdown to HTML in JavaScript *(from memory)* | Markdown converter | Turn Markdown into HTML or check it | Candidate, if it proves retired |
| **JSHint** 2.13.6 | Last release 2022-11-11 (npm); retirement not confirmed | MIT (npm field; file not read) | The JavaScript linter before ESLint *(from memory)* | Linter rules | Check a script for mistakes | License file to read |
| **fuzzaldrin-plus** 0.6.0 | Last release 2017-11-20 (npm) | MIT (LICENSE.md in the package) | Atom's later fuzzy scorer *(from memory)* | Smarter fuzzy scoring (acronyms, word starts) | A second name heart | Alternative to fuzzaldrin |
| **Brackets** (Adobe) | Support ended 2021-09-01; repository archived (Wikipedia) | MIT (Wikipedia; file not read here) | A main web editor of its time | Live preview, quick edit of CSS | Fix a web page in place | License file to read; most of it is tied to its browser shell |
| Atom (editor) | Archived 2022-12-15 (GitHub blog) | MIT (Wikipedia; file not read here) | One of the main editors of its time | Its parts are separate packages (fuzzaldrin above) | — | Taken through fuzzaldrin |
| Q 1.5.1, Zepto 1.2.0 | Q deprecated on npm; Zepto last release 2016 | MIT | Promises; light jQuery | Promises and DOM helpers are now in JavaScript itself | None for MCP | Not taken |

**Not MIT, so no code taken:** Esprima (BSD-2-Clause), UglifyJS (BSD-2-Clause), request (Apache-2.0, deprecated), Mozilla DeepSpeech (MPL-2.0, *from memory*), Apache Wave (Apache-2.0, *from memory*).

## The first chimera (0.0.6)

`plugins/chimera`: one tool, `chimera_find`. fuzzaldrin answers by name, Lunr by content; Lur's tissue sends one query to both, gives a typo or a Korean word ending a second chance in Lunr, and makes one ranking with line numbers. See [plugins/chimera/README.md](../plugins/chimera/README.md).

## 한국어 요약

키메라는 한때 표준이었다가 퇴역한 프로젝트의 핵심(심장)을 거의 그대로 떼어 와 Lur 플러그인 안에서 서로 잇는 방식입니다. 후보 기준은 (a) 최대한 퇴역, (b) 라이선스 파일로 확인한 MIT, (c) 한때 사실상 표준입니다.

- **0.0.6에 가져온 것:** Lunr 2.3.9(본문 전문 검색)와 Atom의 fuzzaldrin 2.1.0(이름 퍼지 찾기). 둘 다 npm 꾸러미 안의 라이선스 파일로 MIT를 확인했습니다.
- **다음 후보:** Tern(코드 참조 추적). 다만 살아 있는 acorn에 기대고 있어 따로 정해야 합니다.
- **출처:** 판단에 쓴 페이지 주소는 ORIGINS.md 4절에 모두 있습니다.
- **확인 못 한 것:** GitHub 저장소는 여기서 읽을 수 없어서 "보관됨"은 GitHub 블로그·위키백과 같은 발표를 근거로 적었습니다. *(from memory)* 표시는 확인하지 않은 내용입니다.
- **MIT가 아닌 것**(Esprima, request, DeepSpeech 등)은 코드를 가져오지 않았습니다.
