# Lur 구조 (0.0.3)

## 목적

MCP 하나로 더 많은 선택지를 만든다. 무엇을 켤지는 사람이 정하고, AI는 켜진 것만 본다.

## 층

```
AI 앱 ──stdio──▶ host/      node.js (Node) · windows/ (Chakra, 미검증) · path.js
                  │
                kernel/     MCP 메시지, 도구 등록, 인수 검사, 클라이언트로 보내는 요청
                  │
                boot/       플러그인 선언 읽기(catalog), 고르기, 문 건네기, 도구 감싸기(server)
                  │
                policy/     루트 경계, 크기 제한, 규칙(등급·임대·플러그인 끄기), 세션 taint, 출처 표시, 웹 문
                  │
              plugins/      document (Urtzi 문서 읽기: core·lib·engine·parts·cli) · folder (예제)
```

본체 = `bin` + `boot` + `kernel` + `policy` + `host`. 본체는 문서를 모릅니다.

- **방향.** 0.0.2에서는 policy가 core를 불러 문서를 읽었습니다(`sourceOf`). 0.0.3에서는 플러그인이 policy의 문(`ctx.files`, `ctx.allow`, `ctx.net`)에 허락을 구합니다. policy는 바이트와 경로만 다룹니다.
- **선언 먼저.** `plugin.json`은 코드를 실행하지 않고 읽습니다. 부분마다 `read`·`write`·`net` 중 무엇을 하는지 말하고, 본체는 말한 문만 줍니다. [PLUGIN.ko.md](PLUGIN.ko.md)
- **사람만 정함.** 확정·거절·임대·플러그인 끄기는 `bin/lur-cli.js`에만 있습니다. 플러그인이 사람의 명령을 더할 때도 `lur-cli`를 거칩니다(`plugin.json`의 `cli`).
- **호스트.** 본체는 `host` 객체만 씁니다. [HOSTS.md](HOSTS.md)

## 원칙

1. **덜 보여 준다.** 지도 먼저, 원문은 필요한 만큼만.
2. **AI가 증명한다.** 근거 주소가 맞지 않는 주장은 통과하지 못한다.
3. **기억은 낡음을 안다.** 스타일은 남기고, 사실은 근거와 함께 산다.
4. **못 본 것을 먼저 말한다.** 범위를 숨기지 않는다.

## 지키는 규칙

- Node 내장 모듈만 씁니다(`node test/run.js`가 검사).
- 용량·시작 시간 예산을 넘지 않습니다(`node scripts/measure.js`). 0.0.3부터 본체 예산이 따로 있습니다(192 KB).
- 본체와 어디서나 도는 플러그인은 ES2017 문법만 씁니다(`node scripts/es2017.js`).
