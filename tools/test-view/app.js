'use strict';
const el = id => document.getElementById(id);
const key = location.hash.slice(1);
let file, handle, baseline = [], busy = false;
const status = text => { el('status').textContent = text; };
function controls() {
  for (const id of ['pick','capture','tests','term','sheet','refs']) el(id).disabled = busy;
  el('check').disabled = busy || !baseline.some(row => row.address);
}
async function run(fn) {
  if (busy) return;
  busy = true; controls();
  try { await fn(); } catch (e) { if (e.name !== 'AbortError') status(e.message); }
  finally { busy = false; controls(); }
}
async function post(route, body) {
  let response;
  try {
    response = await fetch(route, {method:'POST', headers:{'Content-Type':'application/json','X-Lur-Key':key}, body:JSON.stringify(body)});
  } catch {
    throw Error('로컬 실행기에 연결하지 못했습니다. 실행기 창을 열어 둔 채 새로 열린 탭에서 다시 시도하세요.');
  }
  const data = await response.json();
  if (!response.ok) throw Error(data.error || '요청에 실패했습니다.');
  return data;
}
function pickFallback() {
  const input = el('fallback');
  input.value = '';
  return new Promise((resolve, reject) => {
    input.onchange = () => resolve(input.files[0]);
    input.oncancel = () => reject(new DOMException('', 'AbortError'));
    input.click();
  });
}
el('pick').onclick = () => run(async () => {
  let nextHandle, nextFile;
  if (window.showOpenFilePicker) {
    [nextHandle] = await window.showOpenFilePicker({types:[{description:'TXT · XLSX', accept:{'text/plain':['.txt'],'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]});
    nextFile = await nextHandle.getFile();
  } else nextFile = await pickFallback();
  if (!/\.(txt|xlsx)$/i.test(nextFile.name) || nextFile.size > 2000000) throw Error('2 MB 이하의 TXT 또는 XLSX를 선택하세요.');
  handle = nextHandle; file = nextFile; baseline = [];
  el('filename').textContent = file.name;
  el('fields').hidden = false;
  el('results').hidden = true;
  el('xlsx').hidden = !/\.xlsx$/i.test(file.name);
  el('txt').hidden = !el('xlsx').hidden;
  el('preview').hidden = true;
  el('sheet').value = ''; el('term').value = ''; el('refs').value = '';
  status('문서를 읽는 중…');
  const view = await inspect('preview');
  const body = el('previewBody');
  body.replaceChildren();
  if (view.rows) {
    el('previewTitle').textContent = view.sheet + ' · A1:F8 미리보기';
    const table = document.createElement('table');
    for (const row of [['행','A','B','C','D','E','F'], ...view.rows.map((r,i) => [i+1,...r])]) {
      const tr = document.createElement('tr');
      for (const value of row) {
        const cell = node('td',value ?? '');
        cell.style.cssText = 'padding:4px 12px;border-bottom:1px solid #dae2df;white-space:nowrap';
        tr.append(cell);
      }
      table.append(tr);
    }
    body.append(table);
    el('sheet').value = view.sheet; el('refs').value = view.refs.join(', ');
    baseline = view.baseline; draw();
    status(baseline.length ? '첫 시트에서 근거 '+baseline.length+'개를 기록했습니다. 다른 셀을 입력하거나 원본 수정 후 다시 확인하세요.' : 'A1:F8에 값이 없습니다. 확인할 시트와 셀을 입력하세요.');
  } else {
    el('previewTitle').textContent = '텍스트 미리보기 · 처음 1,200자';
    body.append(node('pre',view.text || '(빈 문서)'));
    status('본문을 읽었습니다. 확인할 구절을 입력하고 현재 근거 기록을 누르세요.');
  }
  el('preview').hidden = false;
});
async function inspect(mode) {
  const current = handle ? await handle.getFile() : mode === 'check' ? await pickFallback() : file;
  if (!current || current.name !== file.name) throw Error('처음 기록한 파일과 같은 이름의 문서를 선택하세요.');
  if (current.size > 2000000) throw Error('2 MB 이하의 파일을 선택하세요.');
  const data = await new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(Error('파일을 읽지 못했습니다. 저장한 뒤 다시 선택하세요.'));
    reader.readAsDataURL(current);
  });
  return post('/inspect', {mode, file:current.name, data, term:el('term').value, sheet:el('sheet').value.trim(),
    refs:el('refs').value.split(/[\s,]+/).filter(Boolean), addresses:baseline.filter(r => r.address).map(r => r.address)});
}
function node(tag, text) { const e = document.createElement(tag); e.textContent = text; return e; }
function draw(checks) {
  el('rows').replaceChildren();
  el('results').hidden = !baseline.length;
  let index = 0;
  for (const row of baseline) {
    const card = document.createElement('article');
    const check = row.address && checks ? checks[index++] : null;
    card.append(node('strong', row.label));
    const dl = document.createElement('dl');
    const field = (label,value) => dl.append(node('dt',label),node('dd',value));
    if (row.error) field('인용 실패',row.error);
    else {
      field('원래 값',row.value);
      if (check) {
        field('판정',({exact:'일치',changed:'변경 · 재확인 필요',missing:'위치 없음',mismatch:'불일치'})[check.status] || check.status);
        if (check.status === 'exact') field('현재 값',check.text);
        else if (check.now) field('같은 셀',check.now.value || '(비어 있음)');
        else if (check.candidates?.length) for (const c of check.candidates) field('현재 후보',c.where + ' · ' + (c.context.line || c.text));
        else field('확인 결과',check.reason || '일치하는 근거를 확인할 수 없습니다.');
      }
    }
    card.append(dl);
    if (row.address) { const details = document.createElement('details'); details.append(node('summary','근거 주소'),node('code',row.address)); card.append(details); }
    el('rows').append(card);
  }
}
el('capture').onclick = () => run(async () => {
  baseline = await inspect('capture'); draw();
  status(baseline.some(r => r.address) ? '기록했습니다. 원본을 수정·저장한 뒤 다시 확인하세요.' : '기록된 근거가 없습니다. 입력한 값과 문서를 확인하세요.');
});
el('check').onclick = () => run(async () => { const r = await inspect('check'); draw(r); status('저장된 원본과 비교했습니다.'); });
el('tests').onclick = () => run(async () => {
  status('전체 테스트 실행 중…'); el('logs').hidden = true;
  const r = await post('/tests',{}); el('logs').hidden = false; el('log').textContent = r.output;
  status(r.passed ? '전체 테스트 통과' : '테스트 실패 · 아래 결과를 확인하세요.');
});

