# Windows 내장 JS 엔진(Chakra) 호스트 — 확인 안내

**상태: Windows에서 한 번도 돌려 보지 않았습니다.** 이 폴더의 세 파일은 Linux에서 썼습니다. 컴파일도 하지 않았습니다(C# 컴파일러가 이 작업 환경에 없었음). Windows 11의 `chakra.dll`이 지금도 있고 이 방식(JsRT, "Edge" API)으로 불리는지도 확인하지 않았습니다.

확인한 것은 이것뿐입니다.

- `bootstrap.js`와 본체가 ES2017 문법만 쓰고 Node 전역을 쓰지 않는다(`node scripts/es2017.js`).
- 같은 `bootstrap.js`를 Node의 **빈 vm 컨텍스트**에서, 파일 함수만 흉내 낸 가짜 `__host`와 `C:\…` 경로로 돌리면 MCP 초기화·도구 목록·`folder_read_text`·루트 밖 거절·`lur_info`(호스트 `chakra`)가 맞게 나온다(`node test/run.js`의 마지막 쪽 시험). 이것은 V8이지 Chakra가 아니고, C# 쪽(`LurHost.cs`)은 전혀 거치지 않습니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `LurHost.cs` | chakra.dll의 JsRT를 P/Invoke로 불러 런타임 하나를 만들고, 파일·출력·환경용 네이티브 함수를 `__host`로 주고, `bootstrap.js`를 돌린 뒤 표준 입력 줄마다 `__lur_line(line)`을 부르고 Promise 작업을 비웁니다. 네트워크 함수는 주지 않습니다. C# 5. |
| `bootstrap.js` | 작은 `require`(상대·절대 경로, `index.js`), `host` 객체, `boot.build`로 서버를 만듭니다. |
| `lur-chakra.cmd` | 처음 한 번 .NET Framework에 들어 있는 `csc.exe`로 `LurHost.exe`를 만들고 실행합니다. |

Node.js도, 추가 설치도 필요 없게 하려는 것이 목적입니다. Windows에는 .NET Framework 4.x와 `csc.exe`가 보통 들어 있습니다(이것도 PC마다 확인 필요).

## 확인하는 순서

Lur 폴더(이 README가 `host\windows\`에 있는 폴더)에서 명령 프롬프트로:

1. **컴파일러가 있는지**
   ```
   dir %WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
   dir %WINDIR%\System32\chakra.dll
   ```
   둘 다 있어야 합니다. `chakra.dll`이 없으면 이 호스트는 쓸 수 없고 Node(`bin\lur.js`)를 씁니다.

2. **만들기와 시작** — 메시지는 stderr로만 나옵니다.
   ```
   host\windows\lur-chakra.cmd --root %USERPROFILE%\Documents --plugins folder < NUL
   ```
   기대: 컴파일 오류 없이 `LurHost.exe`가 생기고, `lur 0.0.3 ready on chakra, root …` 한 줄이 나온 뒤 끝납니다(입력이 비어 있으므로).
   - 컴파일 오류 → 오류 줄을 그대로 알려 주세요. C# 5에 없는 문법이나 P/Invoke 선언이 틀렸을 수 있습니다.
   - `JsErrorCode 0x…` → 어느 단계(`where`)인지와 코드를 알려 주세요.

3. **MCP 한 번 주고받기** — `test.jsonl` 파일을 만들고:
   ```
   {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}
   {"jsonrpc":"2.0","id":2,"method":"tools/list"}
   {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"lur_info","arguments":{}}}
   {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"folder_list","arguments":{"limit":5}}}
   ```
   ```
   host\windows\lur-chakra.cmd --root %USERPROFILE%\Documents --plugins folder < test.jsonl
   ```
   기대: 답 네 줄. 2번 답의 도구는 `folder_list`, `folder_read_text`, `lur_info`, `lur_plugins`. 3번 답의 `host.name`은 `chakra`, `plugins`는 `folder.list`, `folder.read`. 4번에 문서 폴더의 파일 다섯 개.

4. **경계** — `folder_read_text`에 `"path":"..\\Windows\\win.ini"`를 주면 루트 밖이라 `isError: true`여야 합니다. 한글 이름 파일을 읽어 글자가 깨지지 않는지도 봅니다.

5. **Claude Desktop** — `command`를 `C:\\경로\\lur\\host\\windows\\lur-chakra.cmd`, `args`를 `["--root", "…", "--plugins", "folder"]`로 연결해 봅니다.

결과를 알려 주시면 이 문서의 상태를 고치겠습니다. 위 단계 중 하나라도 통과하기 전에는 "Chakra에서 돈다"고 쓰지 않습니다.

## 알려진 빈 곳

- document 플러그인은 Node 전용이라(`hosts: ["node"]`) 이 호스트에서는 꺼집니다. 문서 읽기를 Chakra로 옮기려면 그 플러그인의 Node 모듈 사용(fs, crypto, zlib 등)을 먼저 걷어내야 합니다.
- 네트워크(웹 읽기)와 타이머는 없습니다.
- 표준 입력은 줄 단위로 동기 읽기합니다. 서버가 클라이언트에 먼저 묻는 요청(sampling 등)은 이 호스트에서 확인하지 않았습니다.
