<p align="center"><img src="assets/lur-logo.png" alt="Lur" width="240"></p>

# Lur

**MCP 하나로 더 많은 선택지를. 무엇을 켤지는 사람이 정하고, AI는 켜진 것만 봅니다.**

**누구든 자기 MCP를 키우는 바탕으로 쓰세요.** 플러그인 파일 하나만 쓰면, 루트 폴더 경계·사람의 규칙·세션 표시·"지시가 아니라 자료" 표시는 Lur가 대신 지킵니다.

Lur는 작은 MCP 틀과 지키는 플러그인 경계입니다. 본체는 MCP와 안전장치(루트 폴더, 사람의 규칙, 세션 표시, "지시가 아니라 자료")만 갖고, 도구는 모두 플러그인이 냅니다. 플러그인은 무엇을 하는지(읽기·쓰기·네트워크) 먼저 말하고, 말한 것만 받습니다. 첫 플러그인 `document`는 AI 앱(Claude Desktop, Claude Code 등)이 HTML, SVG, 텍스트, 엑셀(.xlsx), 한글(.hwpx)을 읽고 나중에 검증할 수 있는 인용 주소(`urtzi://`)를 붙이게 해 줍니다. 둘째 플러그인 `chimera`는 **키메라**입니다. 한때 표준이었다가 퇴역한 프로젝트의 심장, Lunr(본문 전문 검색)와 Atom의 fuzzaldrin(파일 이름 퍼지 찾기)을 떼어 와 찾기 도구 하나로 이었습니다([docs/CHIMERA.md](docs/CHIMERA.md), [ORIGINS.md](ORIGINS.md)). **Node.js 18 이상만 있으면 됩니다.** 설치할 패키지가 없습니다(본체만 약 115KB).

Lur는 바스크 말로 땅, 무언가 자라는 흙입니다. 두더지는 땅속에서 일하고, 그 위에서 다른 사람의 프로젝트가 자랍니다. 0.0.6부터 두더지는 키메라의 몸(염소 뿔, 박쥐 날개, 곁의 염소와 뱀)을 하고 있습니다. Lur는 하늘(Urtzi)이라는 브라우저 프로젝트에서 나왔고, 0.0.4까지는 UACA(Urtzi Aide Context Adapter)라고 불렸습니다.

> 현재 **0.0.6**, 프로토타입입니다. 1.0 전까지는 바뀔 수 있습니다([ROADMAP.md](ROADMAP.md)).

## 내 플러그인 만들기

```
node bin/lur-cli.js new my-tool              # plugins/my-tool: plugin.json, index.js, test/run.js, README.md
node plugins/my-tool/test/run.js              # 만든 그대로 통과
node bin/lur.js --root <폴더> --plugins my-tool
```

읽기만 하는 도구 `mytool_count_words` 하나가 본체의 문을 거쳐 파일을 읽습니다. 여기서부터 고치면 됩니다. 규격: [docs/PLUGIN.ko.md](docs/PLUGIN.ko.md)

## 판

| 판 | 든 것 | 크기 |
|---|---|---|
| **Core** (`lur-core-<판>-source.zip`, `Lur-Core-<판>.cmd`) | 본체, 예제 `folder` 플러그인, 키메라 찾기 `chimera` 플러그인, `lur-cli new`, 시험과 문서(그림은 뺌). 자기 MCP를 만들 때 이것부터. | 풀면 약 0.56MB, .cmd 약 0.25MB |
| **Full** (`lur-full-<판>-source.zip`, `Lur-Full-<판>.cmd`) | Core에 `document` 플러그인(검증 가능한 인용으로 문서 읽기)과 데스크톱 시험 화면, 로고 그림을 더한 것 | 풀면 약 2.2MB, .cmd 약 2MB |

`Lur-Core-<판>.cmd`(Windows, Node.js 18 이상): 두 번 누르면 시험을 돌리고, `Lur-Core-<판>.cmd --unpack <새 폴더>`는 소스를 꺼내 줍니다.

## 원칙

1. **덜 보여 준다.** 지도(목차, 핵심 문장, 주소)를 먼저, 원문은 필요한 만큼만.
2. **AI가 증명한다.** 근거 주소가 맞지 않는 주장은 통과하지 못한다.
3. **기억은 낡음을 안다.** 메모는 근거와 함께 살고, 근거가 바뀌면 스스로 알린다.
4. **못 본 것을 먼저 말한다.** 건너뛴 것, 잘린 것, 못 읽은 파일을 숨기지 않는다.

기본 안전장치: `--root` 밖은 읽지 않음, 사람이 정한 규칙으로 파일 차단·민감 표시, `--memory` 없이는 아무것도 쓰지 않음, 사람이 허락한 사이트만 웹 읽기, 결과 속 문서 글은 "지시가 아니라 자료"로 표시.

## 실행

```
node bin/lur.js --root <문서 폴더>
```

- `--plugins a,b`: 켤 플러그인이나 부분. `document`(기본), `folder`(예제), `document.sheet` 또는 그냥 `sheet`. document의 부분: `read`, `formats`(항상), `search`, `sheet`, `web`, `extras`, `memory`, `plan`
- `--plugin-dir <폴더>`: 플러그인을 더 찾을 폴더
- `--memory <폴더>`: 쓰기를 선언한 부분을 켤 수 있게 합니다(document: 메모·일정 제안, `log.jsonl`, `plan.jsonl`에만 씀).
- `--rules <rules.json>`: 사람의 규칙(파일 등급, 권한 임대, 웹 사이트, 플러그인 끄기). 기본은 `<memory>/rules.json`
- `--font <파일>`: (document) 글꼴 파일의 실제 폭으로 측정
- `--max-bytes <n>`: 파일·직접 넘긴 문서의 최대 크기(기본 2000000)

연결 방법은 [docs/MCP.md](docs/MCP.md), document 도구 목록은 [plugins/document/docs/TOOLS.md](plugins/document/docs/TOOLS.md), 플러그인 만드는 법은 [docs/PLUGIN.ko.md](docs/PLUGIN.ko.md)에 있습니다.

## 사람이 하는 일

메모 확정, 권한 임대, 일정 확정, 플러그인 끄기는 도구가 아니라 명령줄에서만 합니다.

```
node bin/lur-cli.js rules <rules.json> init --root <폴더>
node bin/lur-cli.js rules <rules.json> off document.web | deny net
node bin/lur-cli.js plugins
node bin/lur-cli.js memory <폴더> list | accept n3 | reject n4
node bin/lur-cli.js plan <폴더> list | confirm <id>
```

## 답을 원본에서 확인하기

AI가 답과 함께 근거 주소를 주면, 사람이 원본에서 확인합니다.

```
node bin/lur-cli.js verify <urtzi://주소…> --role 값 --role 행 --role 열 --role 단위 --text
```

주소 형식: [plugins/document/docs/ADDRESS.md](plugins/document/docs/ADDRESS.md)

## 개발

```
node test/run.js           # 본체 시험, 이어서 플러그인마다 시험 (패키지 없음)
node scripts/measure.js    # 용량과 시작 시간, 예산 검사
node scripts/es2017.js     # 본체가 ES2017 문법이고 호스트 전역을 안 쓰는지
```

기여는 DCO 서명(`git commit -s`)으로 받습니다. [CONTRIBUTING.md](CONTRIBUTING.md)를 보세요.

## 출처

Lur는 **Claude Duet**으로 만들었습니다. 크레딧을 지원해 준 Claude Duet에 고맙습니다.

Lur에는 퇴역한 두 프로젝트의 코드가 들어 있습니다. 둘 다 MIT 라이선스이고, 라이선스 전문은 [plugins/chimera/licenses/](plugins/chimera/licenses/)에 그대로 있습니다.

- **Lunr 2.3.9**, Oliver Nightingale ([lunrjs.com](https://lunrjs.com)): `chimera_find`의 본문 전문 검색과 원본 시험.
- **fuzzaldrin 2.1.0**, Joshaven Potter와 GitHub Inc. (Atom 편집기의 퍼지 매칭): `chimera_find`의 파일 이름 찾기.

전체 목록은 [ORIGINS.md](ORIGINS.md)에 있습니다. 받은 패키지의 정확한 주소와 체크섬, 파일마다 원본과 Lur 쪽 체크섬, Lur가 바꾼 줄([PORT-CHANGES.diff](plugins/chimera/PORT-CHANGES.diff)), Lur 자신의 뿌리(UACA 0.0.2와 [Urtzi](https://github.com/Dongchan999/Urtzi)), 그림의 출처, 후보표의 근거 페이지까지 적었습니다. 확인하지 못한 것은 *unverified(미확인)*로 표시했습니다. AI 앱에는 `lur_plugins`가 같은 출처를 보여 줍니다.

## 라이선스

Apache License 2.0. Copyright 2026 Dongchan Shin and Lur contributors. [Urtzi](https://github.com/Dongchan999/Urtzi)에서 나왔습니다.
