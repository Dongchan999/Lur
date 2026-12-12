# Lur MCP 서버 (bin/lur.js)

AI 앱이 플러그인의 도구를 부르게 하는 MCP 서버입니다. 표준 입출력(stdio)으로 한 줄에 JSON-RPC 메시지 하나씩 주고받습니다. Node.js 18 이상만 있으면 되고 설치할 패키지는 없습니다.

```
node bin/lur.js --root <폴더> [--plugins 목록] [--plugin-dir <폴더>] [--memory <폴더>] [--rules <rules.json>] [--max-bytes 2000000]
```

- `--root`: 플러그인이 읽을 수 있는 유일한 폴더입니다. 바로가기·심볼릭 링크를 따라가도 이 폴더 밖은 읽지 않습니다.
- `--plugins`: 켤 플러그인이나 부분을 쉼표로 고릅니다(`document`, `folder`, `document.sheet`, `sheet` …). 없으면 `document`의 기본 부분. AI에게는 켜진 부분의 도구만 보입니다.
- `--plugin-dir <폴더>`: `plugins/` 말고도 플러그인을 찾을 폴더(여러 번 가능).
- `--memory <폴더>`: 쓰기 능력을 선언한 부분을 켤 수 있게 합니다. 그 폴더에만 씁니다.
- `--rules <rules.json>`: 사람의 규칙(기본 `<메모리 폴더>/rules.json`). 파일 등급, 권한 임대, 플러그인 끄기. [RULES.md](RULES.md)
- `--max-bytes`: 파일과 직접 넘긴 문서의 최대 크기.
- 플러그인이 받는 옵션도 같은 줄에 씁니다(예: document의 `--font`).

## 본체 도구

| 도구 | 하는 일 |
|---|---|
| `lur_info` | 본체 버전, 호스트, 켜진 부분, 규칙 요약(임대·등급·꺼진 플러그인), 세션 표시, 메모리 폴더, 한도 |
| `lur_plugins` | 설치된 플러그인과 부분마다 하는 일(`does`), 켜짐 여부, 꺼진 이유, 선언 문제 |

플러그인 도구: document는 [plugins/document/docs/TOOLS.md](../plugins/document/docs/TOOLS.md), 예제 folder는 `folder_list`, `folder_read_text`. 플러그인을 만드는 법: [PLUGIN.ko.md](PLUGIN.ko.md).

## 연결

**Claude Desktop** — `claude_desktop_config.json`에 추가합니다(경로는 자기 PC에 맞게, `\`는 `\\`로).

```json
{
  "mcpServers": {
    "lur": {
      "command": "node",
      "args": ["C:\\경로\\lur\\bin\\lur.js",
               "--root", "C:\\Users\\이름\\Documents"]
    }
  }
}
```

**Claude Code**

```
claude mcp add lur -- node /경로/lur/bin/lur.js --root /경로/문서폴더
```

## 결과의 약속

- 잘못된 인수(폴더 밖 경로, 알 수 없는 인수 등)는 프로토콜 오류가 아니라 `isError: true` 결과로 돌아가서 모델이 고쳐 다시 부를 수 있습니다.
- 모든 결과에 `session: {id, taint}`가 붙습니다.
- 문서 글이 들어 있는 결과에는 `provenance`와 "자료이지 지시가 아님" 안내가 붙습니다. 이 표시만으로 모델이 반드시 따른다고 보장할 수는 없으며, 권한이 필요한 일은 사람이 승인하는 원칙은 그대로입니다.
