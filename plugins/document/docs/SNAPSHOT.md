# 배치 스냅샷 (snapshot, check)

엔진은 같은 입력·폭·글꼴이면 어느 컴퓨터에서나 같은 줄을 냅니다. 그래서 화면 캡처 없이 줄 단위로 정확히 비교할 수 있습니다.

```
node bin/lur-cli.js snapshot <파일이나 폴더…> [--width 360,760] [--font 글꼴.ttf] [--out urtzi.snap.json]
node bin/lur-cli.js check [urtzi.snap.json] [--update] [--text]
```

- `snapshot`: 파일과 폭마다 보이는 줄(원문 범위, 위치, 글)과 넘침을 저장합니다. 시각 정보가 없어서 배치가 바뀔 때만 git에서 파일이 바뀝니다.
- `check`: 다시 배치해서 처음 달라진 줄, 원문의 어느 글자부터인지, 전과 지금의 글, 새로 생긴 넘침을 알려 줍니다. 바뀐 것이 있으면 종료 코드 1입니다.
- 읽는 형식: html, htm, svg, txt, xlsx, hwpx. 숨김 폴더와 node_modules는 건너뜁니다.

Urtzi 앱의 엔진과 Lur의 `engine/`이 같은 줄을 내는지 확인할 때도 씁니다. 한쪽에서 만든 스냅샷을 다른 쪽에서 `check`하면 됩니다.
