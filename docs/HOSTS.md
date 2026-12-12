# 호스트

본체(kernel·policy·boot)는 Node를 직접 부르지 않고 `host` 객체 하나만 씁니다. 그래서 같은 본체를 다른 JS 엔진 위에 올릴 수 있습니다.

| 호스트 | 파일 | 상태 |
|---|---|---|
| `node` | `host/node.js`, `bin/lur.js` | 시험 통과 |
| `chakra` | `host/windows/` (LurHost.cs, bootstrap.js, lur-chakra.cmd) | **Windows에서 돌려 보지 않음.** Linux에서 코드만 썼고, 같은 bootstrap.js를 Node의 빈 vm 컨텍스트와 가짜 `__host`로 돌린 모의 시험만 통과. 확인 방법: [host/windows/README.md](../host/windows/README.md) |

## host 객체

```
name, version               'node' / 'chakra'
path                        Node path와 같은 답 (host/path.js, win32·posix)
fs { realpath, stat, exists, read, readText, list, writeText, rename, mkdirp }
cwd(), now(), randomHex(n), env(name)
net | null                  웹 읽기 (없으면 net 능력을 선언한 부분은 꺼짐)
timers | null
stdio(server, banner)       표준 입출력으로 MCP 줄 주고받기
write(line), exit(code)
```

## 규칙

- 본체 코드는 ES2017 문법만, 호스트 전역(`process`, `Buffer`, `require`할 Node 모듈 등)은 쓰지 않습니다. `node scripts/es2017.js`가 확인합니다(예외: `policy/net.js`는 net이 있는 호스트에서만 불리므로 `URL`, `TextDecoder`를 씀).
- `require`는 상대 경로만 씁니다. Chakra 호스트의 작은 `require`(bootstrap.js)가 상대·절대 경로와 `index.js`만 풀기 때문입니다.
- Chakra 호스트에는 네트워크가 없습니다(`net = null`). document 플러그인은 `hosts: ["node"]`라 거기서는 꺼지고, folder 예제 플러그인만 켜집니다.
