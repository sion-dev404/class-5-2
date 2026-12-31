// 5학년 2반 누리집 서버 (Cloudflare Worker + D1 + KV + Workers AI)
import { Fail, bodyOf, checkPassword, clean, hashPassword, later, now, sha256 } from './lib.js';
import * as auth from './auth.js';
import { board } from './board.js';
import { deleteUser, members } from './members.js';
import { chat } from './chat.js';
import { cleanRows, extract } from './extract.js';

const ORIGINS = ['https://sion-dev404.github.io', 'http://localhost:5173', 'http://localhost:4173', 'https://localhost'];
const MAX_AI_BYTES = 8 * 1024 * 1024;

async function readTimetable(request, env) {
  const file = (await request.formData()).get('file');
  if (!file || typeof file === 'string') throw new Fail('파일을 골라 주세요.');
  if (file.size > MAX_AI_BYTES) throw new Fail('파일이 너무 커요. 8MB 아래로 해 주세요.', 413);
  let input = { file, name: file.name };
  if (file.type.startsWith('image/')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    input = { image: `data:${file.type};base64,${btoa(binary)}` };
  }
  return extract(env.AI, input);
}

async function route(request, env, reply) {
  const { method } = request;
  const path = new URL(request.url).pathname.split('/').filter(Boolean);
  const at = `${method} /${path.join('/')}`;

  // ---------- 로그인 없이 ----------
  if (at === 'GET /site') {
    const site = await env.DB.prepare('SELECT closed, notice, updated_at FROM site WHERE id = 1').first();
    return reply({ ...site, closed: !!site.closed });
  }
  if (at === 'POST /auth/signup') return reply(await auth.signup(request, env));
  if (at === 'POST /auth/login') return reply(await auth.login(request, env));
  if (at === 'GET /auth/google/start') return auth.googleStart(request, env);
  if (at === 'GET /auth/google/callback') return auth.googleCallback(request, env);
  if (at === 'POST /auth/google/exchange') return reply(await auth.googleExchange(request, env));

  // ---------- 로그인해야 ----------
  const user = await auth.currentUser(request, env);
  if (!user) throw new Fail('다시 로그인해 주세요.', 401);
  const admin = user.role === 'admin';

  if (at === 'GET /me') return reply(auth.publicUser(user));
  if (at === 'POST /visit') return reply(await auth.logVisit(request, env, user.id).then(() => ({ ok: true })));
  if (at === 'POST /auth/logout') {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?1').bind(await sha256(request.headers.get('Authorization').slice(7))).run();
    return reply({ ok: true });
  }
  if (at === 'POST /auth/complete') {
    await auth.completeSignup(request, env, user);
    return reply({ ok: true });
  }
  if (at === 'POST /auth/cancel') {
    if (user.status !== 'pending') throw new Fail('승인된 계정은 선생님께 말씀해 주세요.');
    await deleteUser(env, user.id);
    return reply({ ok: true });
  }

  // ---------- 승인된 사람 (닫혀 있으면 관리자만) ----------
  const site = await env.DB.prepare('SELECT closed FROM site WHERE id = 1').first();
  if (!admin && (site.closed || user.status !== 'approved')) throw new Fail('볼 수 있는 권한이 없어요.', 403);

  if (at === 'PUT /me') {
    await env.DB.prepare('UPDATE users SET nickname = ?1 WHERE id = ?2').bind(clean((await bodyOf(request)).nickname, 10) || null, user.id).run();
    return reply({ ok: true });
  }
  if (at === 'PUT /me/password') {
    const body = await bodyOf(request);
    if (!(await checkPassword(String(body.old ?? ''), user.pass))) throw new Fail('지금 비밀번호가 달라요.');
    if (String(body.next ?? '').length < 8) throw new Fail('새 비밀번호는 8자 이상이에요.');
    await env.DB.prepare('UPDATE users SET pass = ?1 WHERE id = ?2').bind(await hashPassword(String(body.next).slice(0, 100)), user.id).run();
    return reply({ ok: true });
  }
  if (path[0] === 'posts' || path[0] === 'comments' || path[0] === 'files') return board(request, env, user, path, reply);
  if (path[0] === 'chat') return chat(request, env, user, reply);
  if (at === 'GET /timetable') {
    const saved = await env.DB.prepare('SELECT rows, updated_at FROM timetable WHERE id = 1').first();
    return reply({ rows: saved ? JSON.parse(saved.rows) : [], updated_at: saved?.updated_at ?? null });
  }

  // ---------- 관리자만 ----------
  if (!admin) throw new Fail('관리자만 쓸 수 있어요.', 403);
  if (path[0] === 'members') return members(request, env, path, reply);
  if (at === 'PUT /site') {
    const body = await bodyOf(request);
    if (typeof body.closed === 'boolean') await env.DB.prepare('UPDATE site SET closed = ?1, updated_at = ?2 WHERE id = 1').bind(body.closed ? 1 : 0, now()).run();
    if (clean(body.notice, 300)) await env.DB.prepare('UPDATE site SET notice = ?1, updated_at = ?2 WHERE id = 1').bind(clean(body.notice, 300), now()).run();
    return reply({ ok: true });
  }
  if (at === 'POST /site/signout') {
    const done = await env.DB.prepare("DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role <> 'admin')").run();
    return reply({ count: done.meta.changes });
  }
  if (at === 'PUT /timetable') {
    const body = await bodyOf(request);
    if (!Array.isArray(body.rows)) throw new Fail('시간표 모양이 잘못됐어요.');
    await env.DB.prepare('INSERT INTO timetable (id, rows, updated_at) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET rows = ?1, updated_at = ?2').bind(JSON.stringify(cleanRows(body.rows)), now()).run();
    return reply({ ok: true });
  }
  if (at === 'POST /read') return reply(await readTimetable(request, env));
  throw new Fail('없는 주소예요.', 404);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') ?? '';
    const cors = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
      Vary: 'Origin',
    };
    const reply = (body, status = 200, headers = {}) =>
      body instanceof ReadableStream ? new Response(body, { status, headers: { ...cors, ...headers } }) : Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    try {
      // 가끔 지난 로그인·실패 기록 청소
      if (Math.random() < 0.01) {
        ctx.waitUntil(env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(now()), env.DB.prepare('DELETE FROM oauth WHERE expires_at < ?1').bind(now()), env.DB.prepare('DELETE FROM failures WHERE at < ?1').bind(later(-3600))]));
      }
      return await route(request, env, reply);
    } catch (error) {
      if (!(error instanceof Fail)) console.error(error);
      return reply({ error: error instanceof Fail ? error.message : '서버에 문제가 생겼어요.' }, error.status ?? 500);
    }
  },
};
