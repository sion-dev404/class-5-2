// 게시판: 목록, 읽기, 쓰기, 댓글, 공감, 파일
import { api } from '../api.js';
import { isAdmin } from '../auth.js';
import { el, errorBox, formatDateTime, loading, message, withBusy } from '../ui.js';

export const title = '게시판';

const who = (row) => (row.username ? `${row.nickname ?? row.username}${row.role === 'admin' ? ' (선생님)' : ''}` : '(알 수 없음)');
const size = (bytes) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`);
const SHOW = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

// 버튼을 누르면 할 일 (실패하면 status 에 알림)
function action(label, className, status, task, ask) {
  const button = el('button', { type: 'button', class: className }, label);
  button.addEventListener('click', () => {
    if (ask && !confirm(ask)) return;
    withBusy(button, () => task().catch((error) => status.replaceChildren(errorBox(error))));
  });
  return button;
}

export async function render(view, ctx) {
  const [first, second] = ctx.params;
  if (first === 'new') return editor(view, null);
  const box = el('div', {}, loading());
  view.append(box);
  try {
    if (!first) await list(box, ctx);
    else if (second === 'edit') {
      const { post } = await api(`/posts/${first}`);
      box.remove();
      editor(view, post);
    } else await read(box, ctx, first);
  } catch (error) {
    box.replaceChildren(errorBox(error), el('a', { href: '#/board' }, '목록으로'));
  }
}

async function list(box, ctx) {
  const page = Number(ctx.query.get('page')) || 1;
  const { posts, pages } = await api(`/posts?page=${page}`);
  box.replaceChildren(
    el('div', { class: 'toolbar' }, el('h1', {}, '게시판'), el('span', { class: 'spacer' }), el('a', { class: 'button', href: '#/board/new' }, '글쓰기')),
    el(
      'section',
      { class: 'card' },
      posts.length
        ? el('ul', { class: 'list' }, posts.map((p) =>
            el('li', {}, el('a', { class: 'row-link', href: `#/board/${p.id}` }, el('div', { class: 'row-title' }, p.title),
              el('div', { class: 'row-meta' }, `${who(p)} · ${formatDateTime(p.created_at)} · 댓글 ${p.comments} · 공감 ${p.likes}${p.files ? ` · 파일 ${p.files}` : ''}`)))))
        : message('아직 글이 없어요. 첫 글을 써 보세요.'),
    ),
    pages > 1
      ? el('div', { class: 'actions center' }, page > 1 ? el('a', { href: `#/board?page=${page - 1}` }, '이전') : null, el('span', {}, `${page} / ${pages}`), page < pages ? el('a', { href: `#/board?page=${page + 1}` }, '다음') : null)
      : '',
  );
}

function editor(view, post) {
  const titleInput = el('input', { id: 'p-title', maxlength: '100', required: true, value: post?.title });
  const content = el('textarea', { id: 'p-content', maxlength: '3000', rows: '10', required: true }, post?.content ?? '');
  const files = el('input', { id: 'p-files', type: 'file', multiple: true });
  const status = el('div');
  const submit = el('button', { type: 'submit' }, post ? '고치기' : '올리기');
  const form = el('form', { class: 'card' },
    el('label', { for: 'p-title' }, '제목'), titleInput,
    el('label', { for: 'p-content' }, '내용'), content,
    el('label', { for: 'p-files' }, '사진·파일 (5개까지, 하나에 10MB)'), files,
    status,
    el('div', { class: 'actions' }, el('a', { href: post ? `#/board/${post.id}` : '#/board' }, '취소'), el('span', { class: 'spacer' }), submit));

  let savedId = post?.id;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    withBusy(submit, async () => {
      try {
        const json = { title: titleInput.value, content: content.value };
        if (savedId) await api(`/posts/${savedId}`, { method: 'PUT', json });
        else ({ id: savedId } = await api('/posts', { method: 'POST', json }));
        for (const file of files.files) {
          const body = new FormData();
          body.append('file', file);
          await api(`/posts/${savedId}/files`, { method: 'POST', form: body });
        }
        location.hash = `#/board/${savedId}`;
      } catch (error) {
        status.replaceChildren(errorBox(error));
      }
    });
  });
  view.append(el('h1', {}, post ? '글 고치기' : '글쓰기'), form);
}

function attachment(file, canRemove, status, refresh) {
  const link = el('button', { type: 'button', class: 'secondary small' }, `${file.name} (${size(file.size)}) 받기`);
  link.addEventListener('click', () =>
    withBusy(link, async () => {
      try {
        const url = URL.createObjectURL(await api(`/files/${file.id}`, { blob: true }));
        el('a', { href: url, download: file.name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } catch (error) {
        status.replaceChildren(errorBox(error));
      }
    }));
  const picture = SHOW.includes(file.type) ? el('img', { class: 'post-image', alt: file.name }) : null;
  if (picture) api(`/files/${file.id}`, { blob: true }).then((blob) => (picture.src = URL.createObjectURL(new Blob([blob], { type: file.type })))).catch(() => picture.remove());
  return el('li', {}, picture, link, canRemove ? action('파일 삭제', 'danger small', status, async () => { await api(`/files/${file.id}`, { method: 'DELETE' }); refresh(); }, '이 파일을 지울까요?') : null);
}

async function read(box, ctx, id) {
  const { post, comments, likes, liked, files } = await api(`/posts/${id}`);
  const mine = post.author_id === ctx.user.id;
  const status = el('div');
  const commentInput = el('input', { maxlength: '500', placeholder: '댓글', 'aria-label': '댓글' });
  const commentButton = el('button', { type: 'submit' }, '달기');
  const commentForm = el('form', { class: 'talk-form' }, commentInput, commentButton);
  commentForm.addEventListener('submit', (event) => {
    event.preventDefault();
    withBusy(commentButton, async () => {
      try {
        await api(`/posts/${id}/comments`, { method: 'POST', json: { content: commentInput.value } });
        ctx.refresh();
      } catch (error) {
        status.replaceChildren(errorBox(error));
      }
    });
  });

  box.replaceChildren(
    el('article', { class: 'card' },
      el('h1', { class: 'row-title' }, post.title),
      el('div', { class: 'row-meta' }, `${who(post)} · ${formatDateTime(post.created_at)}${post.updated_at !== post.created_at ? ' (고침)' : ''}`),
      el('p', { class: 'body-text' }, post.content),
      files.length ? el('ul', { class: 'list' }, files.map((f) => attachment(f, mine || isAdmin(ctx.user), status, ctx.refresh))) : null,
      action(`${liked ? '공감 취소' : '공감'} ${likes}`, liked ? '' : 'secondary', status, async () => { await api(`/posts/${id}/like`, { method: 'POST' }); ctx.refresh(); }),
      el('h2', {}, `댓글 ${comments.length}`),
      el('ul', { class: 'list' }, comments.map((c) =>
        el('li', {}, el('div', { class: 'row-meta' }, `${who(c)} · ${formatDateTime(c.created_at)}`), el('p', { class: 'body-text' }, c.content),
          c.author_id === ctx.user.id || isAdmin(ctx.user) ? action('삭제', 'danger small', status, async () => { await api(`/comments/${c.id}`, { method: 'DELETE' }); ctx.refresh(); }, '이 댓글을 지울까요?') : null))),
      commentForm,
      status,
      el('div', { class: 'actions' }, el('a', { href: '#/board' }, '목록으로'), el('span', { class: 'spacer' }),
        mine ? el('a', { class: 'button', href: `#/board/${id}/edit` }, '수정') : null,
        mine || isAdmin(ctx.user) ? action('글 삭제', 'danger', status, async () => { await api(`/posts/${id}`, { method: 'DELETE' }); location.hash = '#/board'; }, '이 글을 삭제할까요? 되돌릴 수 없어요.') : null)),
  );
}
