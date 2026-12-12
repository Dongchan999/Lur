# urtzi:// addresses, version 2

*Status: 0.0.2 draft. Frozen at 1.0.*

## Goal

When an AI answers from a document, a person can check the answer in the original. The first case this spec was drawn from: a person asks "What were sales in 2025?", the AI finds `120` in a workbook, and the person needs four cells to check it: the value `C8`, the row label `A8` (매출), the column label `C3` (2025) and the unit `A1` (단위: 억 원).

## Form

```
urtzi://<document>@<version>/<kind>/<place>~<check>
```

| Part | What it is | Who decides |
|---|---|---|
| document | The file, as a path under the server root, `/` between folders. `-` when there is no file (text passed in, a web page). | common |
| version | 16 hex: the reader's **content hash** of the document. | each format reader |
| kind + place | Where in the document. | each format reader |
| check | 8 hex of SHA-256 of what the place shows (UTF-8). | common |

Only the characters that would break the address or get lost in copying are escaped, as `%XX`: `%`, `@`, `~`, `#`, `?`, white space and control characters. Korean and other letters stay as they are.

```
urtzi://실적%202025.xlsx@df0a686eaaaa4956/cell/매출%20현황!C8~2abaca49
urtzi://notes/a.txt@422a9ec8e22718ad/lines/2-2:18-24~cf03f1c7
urtzi://report.html@9c1e04b7a2d35f60/text/0-6~e9dacab0
```

## Kinds of place

| Kind | Place | Used for | Check over |
|---|---|---|---|
| `cell` | `<sheet name>!<cell>`, like `매출 현황!C8` | Excel workbooks | the cell as displayed (`1,234원`, `2026-11-29`) |
| `lines` | `<first>-<last>:<start>-<end>` | plain text files | the text from start to end |
| `text` | `<start>-<end>` | HTML, SVG, HWPX, a workbook read as tables, web pages | the text from start to end |

- Sheets are named, not numbered: a person finds `매출 현황!C8` directly, and moving the sheet keeps it right.
- Lines count the file's own line breaks (CRLF, CR and LF all count once), from 1. Wrapping on screen does not change them. The person sees `12–14줄`; the offsets are for highlighting.
- Offsets are UTF-16 code units into the document's reading text.

## Versions (content hashes)

| Format | The version covers | It leaves out |
|---|---|---|
| xlsx | sheet names, hidden or not, every cell as displayed, merged areas | the zip's metadata (save times, app), the order of sheets |
| txt, html, svg | the text | a byte order mark, CRLF vs LF |
| hwpx | the document as read (sections, paragraphs, tables) | package metadata |

So opening a workbook and saving it again keeps the version; inserting a row changes it.

## One place per address, several addresses per answer

An address points at one place. An answer carries as many as it needs, each with a role the AI gives (value, row label, column label, unit …). The reader does not need to know what "sales" means; it only says whether each place still shows what was cited.

```json
{ "evidence": [
  { "role": "value",        "address": "urtzi://…/cell/매출%20현황!C8~2abaca49" },
  { "role": "row label",    "address": "urtzi://…/cell/매출%20현황!A8~ecf51b1f" },
  { "role": "column label", "address": "urtzi://…/cell/매출%20현황!C3~b2b2f104" },
  { "role": "unit",         "address": "urtzi://…/cell/매출%20현황!A1~ddb57fe2" } ] }
```

## Resolving

| Status | Meaning | Review |
|---|---|---|
| `exact` | Same version, and the place shows what was cited. | ok |
| `changed` | The document changed after it was cited. | recheck |
| `missing` | The place is not there (no such sheet, range past the end, not a workbook). | recheck |
| `mismatch` | Same version, but the place shows something else: the address was copied wrong, or the reader changed. | recheck |

A set of addresses is `confirmed` only when every one is `exact`; otherwise `recheck`.

**Rule: an address is never reused silently after the document changed.** If a row is inserted above, `C8` still opens but may hold another item.

- Cells: `changed` with the reason, and what the cell shows now, marked as possibly another item. No guessing of a new cell.
- Text: `changed`, plus **candidates**: where the cited text is now, with its line (text files) or the sentences before and after. A person confirms a candidate and cites it anew; nothing is relinked automatically. Automatic relinking may come later, if it is really needed.

## Coverage

A result that reads part of a document says what it read and what it did not, so an AI can see the gap before it answers:

| Field | Meaning |
|---|---|
| `read` | What was read (`매출 현황!A1:C9`) |
| `available` | What the document has (sheets and their used areas) |
| `notRead` | What exists but was not read (other sheets) |
| `additionalCells` | When citations return values outside the returned rows, their sheet and unique cell references in request order. Empty cells and failed citations are excluded. |
| `skipped` | What the reader tried and could not read |

## Old addresses

Urtzi MCP 0.9.4 made `urtzi://<16 hex of the file bytes>/<start>-<end>~<check>`. They are still read, as `text` places, under the same rule: when the file bytes differ, the result is `changed` with candidates.

## Common and per format

| Common (this spec) | Per format reader |
|---|---|
| the form `urtzi://doc@version/kind/place~check` | what goes into the version |
| escaping, the check | the place syntax (cell, lines, text) |
| statuses and the no-silent-reuse rule | what "shown" means (display formats, dates, merged cells) |
| several addresses per answer, roles | candidates after a change (text: yes; cells: not yet) |
| coverage fields | |

---

## 한국어 요약

- **목표:** AI가 문서에서 찾은 답을 사람이 원본에서 다시 확인할 수 있다.
- **주소 하나는 한 위치, 답 하나에 주소 여러 개.** 역할(값, 행 이름, 열 이름, 단위)은 AI가 붙이는 꼬리표이고, 엔진은 뜻을 몰라도 된다.
- **엑셀은 시트 이름으로** (`매출 현황!C8`). 이름을 찾을 수 없으면 `changed`.
- **텍스트는 줄 범위와 글자 위치를 함께.** 사람에게는 `12–14줄`, 강조에는 글자 위치. 줄은 원문 줄바꿈 기준.
- **판본은 내용 해시.** 다시 저장만 한 파일은 같은 판본, 행을 넣으면 다른 판본.
- **원본이 바뀌면 조용히 재사용하지 않는다.** 엑셀은 재확인 요청, 글 문서는 새 위치를 앞뒤 문장과 함께 후보로만 보여 주고 사람이 확인한 뒤 새로 인용한다.
- **사람의 확인:** `node bin/lur-cli.js verify <주소…> --role 값 … --text`
