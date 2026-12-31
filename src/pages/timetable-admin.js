// 관리자: 시간표 사진·파일 올리기 → AI가 읽기 → 고치기 → 저장
import { supabase } from '../supabase.js';
import { isAdmin } from '../auth.js';
import { TIMETABLE_WORKER_URL } from '../config.js';
import { el, errorBox, loading, message, withBusy } from '../ui.js';
import { DAYS, fetchTimetable } from '../timetable.js';

export const title = '시간표';

// 큰 사진은 줄여서 보냄 (긴 쪽 1800px)
async function shrink(file) {
  if (!file.type.startsWith('image/')) return file;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  const canvas = el('canvas', { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  const draw = canvas.getContext('2d');
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  return new File([blob], 'timetable.jpg', { type: 'image/jpeg' });
}

async function readWithAi(file) {
  const { data } = await supabase.auth.getSession();
  const body = new FormData();
  body.append('file', await shrink(file));
  const res = await fetch(TIMETABLE_WORKER_URL, { method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token}` }, body });
  const result = await res.json().catch(() => ({}));
  if (!res.ok || !result.rows) throw new Error(result.error ?? `AI 서버 오류 (${res.status})`);
  return result.rows;
}

export async function render(view, ctx) {
  if (!isAdmin(ctx.user)) {
    view.append(message('선생님만 볼 수 있는 화면이에요.', 'error'));
    return;
  }
  view.append(el('h1', {}, '시간표 올리기'));
  const box = el('div', {}, loading());
  view.append(box);

  const { data, error } = await fetchTimetable();
  if (error) {
    box.replaceChildren(error.code === 'PGRST205' ? message('먼저 Supabase에서 supabase/reopen.sql 을 실행해 주세요.', 'warn') : errorBox(error));
    return;
  }

  const status = el('div');
  const tbody = el('tbody');
  const addRow = (row = { label: '', time: '', cells: [] }) => {
    const field = (value, label, max) => el('input', { value: value ?? '', 'aria-label': label, maxlength: max });
    const remove = el('button', { type: 'button', class: 'secondary small' }, '삭제');
    const tr = el(
      'tr',
      {},
      el('td', {}, field(row.label, '교시', '20'), field(row.time, '시간', '20')),
      DAYS.map((day, i) => el('td', {}, field(row.cells[i], `${day}요일 과목`, '30'))),
      el('td', {}, remove),
    );
    remove.addEventListener('click', () => tr.remove());
    tbody.append(tr);
  };
  const setRows = (rows) => {
    tbody.replaceChildren();
    rows.forEach(addRow);
  };
  const getRows = () =>
    [...tbody.rows]
      .map((tr) => {
        const [label, time, ...cells] = [...tr.querySelectorAll('input')].map((input) => input.value.trim());
        return { label, time, cells };
      })
      .filter((row) => row.label || row.cells.some(Boolean));
  setRows(data?.rows ?? []);

  const fileInput = el('input', { id: 'tt-file', type: 'file', accept: 'image/*,.pdf,.xlsx,.docx,.csv' });
  const readButton = el('button', { type: 'button' }, 'AI로 읽기');
  readButton.addEventListener('click', () =>
    withBusy(readButton, async () => {
      const file = fileInput.files[0];
      if (!file) return status.replaceChildren(message('사진이나 파일을 먼저 골라 주세요.', 'error'));
      status.replaceChildren(message('AI가 읽는 중이에요… 30초쯤 걸릴 수 있어요.'));
      try {
        setRows(await readWithAi(file));
        status.replaceChildren(message('다 읽었어요. 틀린 칸을 고친 뒤 "저장"을 눌러야 학생에게 보여요.', 'warn'));
      } catch (readError) {
        status.replaceChildren(message(readError.message, 'error'));
      }
    }),
  );

  const saveButton = el('button', { type: 'button' }, '저장하고 학생에게 보여 주기');
  saveButton.addEventListener('click', () =>
    withBusy(saveButton, async () => {
      const { error: saveError } = await supabase.from('timetable').upsert({ id: 1, rows: getRows(), updated_at: new Date().toISOString() });
      status.replaceChildren(saveError ? errorBox(saveError) : message('저장했어요.', 'ok'));
    }),
  );

  box.replaceChildren(
    el('section', { class: 'card' }, el('label', { for: 'tt-file' }, '시간표 사진 또는 파일 (사진, PDF, 엑셀, 워드)'), fileInput, el('p', { class: 'row-meta' }, '한글(hwp) 파일은 화면을 캡처해서 올려 주세요.'), el('div', { class: 'actions' }, readButton)),
    status,
    el(
      'section',
      { class: 'card' },
      el('h2', {}, '표 확인하고 고치기'),
      el('div', { class: 'table-wrap' }, el('table', { class: 'timetable edit' }, el('thead', {}, el('tr', {}, el('th', {}, '교시·시간'), DAYS.map((day) => el('th', {}, day)), el('th', {}))), tbody)),
      el('div', { class: 'actions' }, el('button', { type: 'button', class: 'secondary', onclick: () => addRow() }, '줄 더하기'), saveButton),
    ),
  );
}
