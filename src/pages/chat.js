// 단톡: 우리 반 모두가 함께 이야기하는 방. 3초마다 새 글을 확인
import { isAdmin } from '../auth.js';
import { el, errorBox, formatDateTime, message, withBusy } from '../ui.js';
import { callWorker } from '../timetable.js';

export const title = '단톡';

export function render(view, ctx) {
  const isTeacher = isAdmin(ctx.user);
  const list = el('ul', { class: 'talk', 'aria-live': 'polite' });
  const status = el('div');
  const input = el('input', { maxlength: '300', placeholder: '친구를 배려하는 말을 써 주세요', autocomplete: 'off', 'aria-label': '보낼 말' });
  const send = el('button', { type: 'submit' }, '보내기');
  const form = el('form', { class: 'talk-form' }, input, send);
  view.append(el('h1', {}, '우리 반 단톡'), el('section', { class: 'card' }, list, form, status));

  let shown = '';
  async function load() {
    const { messages } = await callWorker('/chat');
    const key = messages.map((m) => m.id).join();
    if (key === shown) return;
    const atBottom = !shown || list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    shown = key;
    list.replaceChildren(
      ...(messages.length
        ? messages.map((m) => {
            const remove = el('button', { type: 'button', class: 'talk-remove' }, '지우기');
            remove.addEventListener('click', async () => {
              if (!confirm('이 말을 지울까요?')) return;
              await callWorker(`/chat?id=${m.id}`, { method: 'DELETE' }).catch((e) => status.replaceChildren(errorBox(e)));
              load();
            });
            return el(
              'li',
              { class: m.mine ? 'mine' : null },
              el('span', { class: 'talk-name' }, m.admin ? `${m.name} (선생님)` : m.name),
              el('p', { class: 'talk-text' }, m.text),
              el('span', { class: 'row-meta' }, formatDateTime(m.created_at)),
              m.mine || isTeacher ? remove : null,
            );
          })
        : [el('li', {}, message('첫 말을 남겨 보세요.'))]),
    );
    if (atBottom) list.scrollTop = list.scrollHeight;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    withBusy(send, async () => {
      try {
        await callWorker('/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
        input.value = '';
        status.replaceChildren();
        await load();
      } catch (error) {
        status.replaceChildren(errorBox(error));
      }
      input.focus();
    });
  });

  // 화면을 벗어나면 확인을 멈춤
  async function poll() {
    if (!document.hidden) await load().catch((error) => status.replaceChildren(errorBox(error)));
    setTimeout(() => view.isConnected && poll(), 3000);
  }
  poll();
}
