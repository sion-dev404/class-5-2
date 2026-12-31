// 게시판: 글·댓글·공감·첨부파일 (파일 내용은 KV, 정보는 D1)
import { Fail, bodyOf, clean, now } from './lib.js';

const PAGE = 15;
const MAX_FILE = 10 * 1024 * 1024;
const MAX_FILES = 5;
const AUTHOR = 'u.username, u.nickname, u.role';

export async function removePost(env, id) {
  const { results } = await env.DB.prepare('SELECT id FROM files WHERE post_id = ?1').bind(id).all();
  await Promise.all(results.map((f) => env.FILES.delete(f.id)));
  await env.DB.batch(['DELETE FROM files WHERE post_id = ?1', 'DELETE FROM comments WHERE post_id = ?1', 'DELETE FROM likes WHERE post_id = ?1', 'DELETE FROM posts WHERE id = ?1'].map((sql) => env.DB.prepare(sql).bind(id)));
}

const postInput = async (request) => {
  const body = await bodyOf(request);
  const title = clean(body.title, 100);
  const content = clean(body.content, 3000);
  if (!title || !content) throw new Fail('제목과 내용을 써 주세요.');
  return { title, content };
};

// path: ['posts', id?, 'like'|'comments'|'files'?]
export async function board(request, env, user, path, reply) {
  const { method } = request;
  const [kind, rawId, sub] = path;
  const id = Number(rawId);
  const admin = user.role === 'admin';
  const db = env.DB;

  if (kind === 'comments' && method === 'DELETE') {
    await db.prepare('DELETE FROM comments WHERE id = ?1 AND (?2 = 1 OR author_id = ?3)').bind(id, admin ? 1 : 0, user.id).run();
    return reply({ ok: true });
  }

  if (kind === 'files') {
    const file = await db.prepare('SELECT f.*, p.author_id FROM files f JOIN posts p ON p.id = f.post_id WHERE f.id = ?1').bind(rawId).first();
    if (!file) throw new Fail('없는 파일이에요.', 404);
    if (method === 'DELETE') {
      if (!admin && file.author_id !== user.id) throw new Fail('권한이 없어요.', 403);
      await env.FILES.delete(file.id);
      await db.prepare('DELETE FROM files WHERE id = ?1').bind(file.id).run();
      return reply({ ok: true });
    }
    const data = await env.FILES.get(file.id, 'stream');
    if (!data) throw new Fail('파일을 찾지 못했어요. 잠시 뒤에 다시 해 주세요.', 404);
    return reply(data, 200, { 'Content-Type': file.type, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'X-Content-Type-Options': 'nosniff' });
  }

  if (!rawId) {
    if (method === 'GET') {
      const page = Math.max(1, Number(new URL(request.url).searchParams.get('page')) || 1);
      const [{ results }, total] = await Promise.all([
        db.prepare(`SELECT p.id, p.title, p.created_at, p.author_id, ${AUTHOR},
          (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments,
          (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes,
          (SELECT COUNT(*) FROM files f WHERE f.post_id = p.id) AS files
          FROM posts p LEFT JOIN users u ON u.id = p.author_id ORDER BY p.id DESC LIMIT ${PAGE} OFFSET ?1`).bind((page - 1) * PAGE).all(),
        db.prepare('SELECT COUNT(*) AS n FROM posts').first(),
      ]);
      return reply({ posts: results, pages: Math.max(1, Math.ceil(total.n / PAGE)) });
    }
    if (method === 'POST') {
      const { title, content } = await postInput(request);
      const row = await db.prepare('INSERT INTO posts (author_id, title, content, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4) RETURNING id').bind(user.id, title, content, now()).first();
      return reply({ id: row.id });
    }
  }

  const post = await db.prepare(`SELECT p.*, ${AUTHOR} FROM posts p LEFT JOIN users u ON u.id = p.author_id WHERE p.id = ?1`).bind(id).first();
  if (!post) throw new Fail('없는 글이에요. 지워졌을 수도 있어요.', 404);
  const mine = post.author_id === user.id;

  if (!sub) {
    if (method === 'GET') {
      const [comments, likes, files] = await Promise.all([
        db.prepare(`SELECT c.id, c.content, c.created_at, c.author_id, ${AUTHOR} FROM comments c LEFT JOIN users u ON u.id = c.author_id WHERE c.post_id = ?1 ORDER BY c.id`).bind(id).all(),
        db.prepare('SELECT user_id FROM likes WHERE post_id = ?1').bind(id).all(),
        db.prepare('SELECT id, name, type, size FROM files WHERE post_id = ?1').bind(id).all(),
      ]);
      return reply({ post, comments: comments.results, likes: likes.results.length, liked: likes.results.some((l) => l.user_id === user.id), files: files.results });
    }
    if (method === 'PUT') {
      if (!mine) throw new Fail('내가 쓴 글만 고칠 수 있어요.', 403);
      const { title, content } = await postInput(request);
      await db.prepare('UPDATE posts SET title = ?1, content = ?2, updated_at = ?3 WHERE id = ?4').bind(title, content, now(), id).run();
      return reply({ id });
    }
    if (method === 'DELETE') {
      if (!mine && !admin) throw new Fail('권한이 없어요.', 403);
      await removePost(env, id);
      return reply({ ok: true });
    }
  }
  if (sub === 'like' && method === 'POST') {
    const removed = await db.prepare('DELETE FROM likes WHERE post_id = ?1 AND user_id = ?2 RETURNING post_id').bind(id, user.id).first();
    if (!removed) await db.prepare('INSERT INTO likes VALUES (?1, ?2)').bind(id, user.id).run();
    return reply({ ok: true });
  }
  if (sub === 'comments' && method === 'POST') {
    const content = clean((await bodyOf(request)).content, 500);
    if (!content) throw new Fail('댓글을 써 주세요.');
    await db.prepare('INSERT INTO comments (post_id, author_id, content, created_at) VALUES (?1, ?2, ?3, ?4)').bind(id, user.id, content, now()).run();
    return reply({ ok: true });
  }
  if (sub === 'files' && method === 'POST') {
    if (!mine) throw new Fail('내 글에만 붙일 수 있어요.', 403);
    const file = (await request.formData()).get('file');
    if (!file || typeof file === 'string') throw new Fail('파일을 골라 주세요.');
    if (file.size > MAX_FILE) throw new Fail('파일은 10MB까지 올릴 수 있어요.', 413);
    const count = await db.prepare('SELECT COUNT(*) AS n FROM files WHERE post_id = ?1').bind(id).first();
    if (count.n >= MAX_FILES) throw new Fail(`파일은 ${MAX_FILES}개까지예요.`);
    const fileId = crypto.randomUUID();
    await env.FILES.put(fileId, await file.arrayBuffer());
    await db.prepare('INSERT INTO files VALUES (?1, ?2, ?3, ?4, ?5)').bind(fileId, id, clean(file.name, 150) || '파일', file.type || 'application/octet-stream', file.size).run();
    return reply({ ok: true });
  }
  throw new Fail('잘못된 요청이에요.', 405);
}
