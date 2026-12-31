// 로그인·가입·Google 로그인
import { Fail, bodyOf, checkPassword, clean, hashPassword, later, now, randomToken, sha256 } from './lib.js';

const USERNAME = /^[a-z0-9_]{2,30}$/;
const SESSION_SECONDS = 60 * 60 * 24 * 30;

export const publicUser = (u) => ({
  id: u.id,
  username: u.username,
  nickname: u.nickname,
  role: u.role,
  status: u.status,
  privacy_agreed_at: u.privacy_agreed_at,
  email: u.email,
  realName: u.real_name,
});

export async function currentUser(request, env) {
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  if (!token) return null;
  return env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?1 AND s.expires_at > ?2')
    .bind(await sha256(token), now())
    .first();
}

export async function logVisit(request, env, userId) {
  await env.DB.batch([
    env.DB.prepare('INSERT INTO logs VALUES (?1, ?2, ?3, ?4)').bind(userId, request.headers.get('CF-Connecting-IP'), clean(request.headers.get('User-Agent'), 200), now()),
    env.DB.prepare('DELETE FROM logs WHERE created_at < ?1').bind(later(-60 * 60 * 24 * 365)),
  ]);
}

async function newSession(request, env, userId) {
  const token = randomToken();
  await env.DB.prepare('INSERT INTO sessions VALUES (?1, ?2, ?3)').bind(await sha256(token), userId, later(SESSION_SECONDS)).run();
  await logVisit(request, env, userId);
  return { token };
}

const insertUser = (env, user) =>
  env.DB.prepare('INSERT INTO users (id, username, pass, google_sub, email, real_name, privacy_agreed_at, privacy_version, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)')
    .bind(user.id, user.username, user.pass ?? null, user.sub ?? null, user.email ?? null, user.realName ?? null, user.agreedAt ?? null, user.version ?? null, now())
    .run();

export async function signup(request, env) {
  const body = await bodyOf(request);
  const username = clean(body.id, 40).toLowerCase();
  const password = String(body.password ?? '');
  const realName = clean(body.name, 20);
  if (!USERNAME.test(username)) throw new Fail('아이디는 영어 소문자·숫자·_ 2~30자로 해 주세요.');
  if (password.length < 8 || password.length > 100) throw new Fail('비밀번호는 8자 이상으로 해 주세요.');
  if (!realName || !body.privacyVersion) throw new Fail('이름과 동의가 필요해요.');
  if (await env.DB.prepare('SELECT 1 FROM users WHERE username = ?1').bind(username).first()) throw new Fail('이미 있는 아이디예요.');
  const id = crypto.randomUUID();
  await insertUser(env, { id, username, pass: await hashPassword(password), realName, agreedAt: now(), version: clean(body.privacyVersion, 30) });
  return newSession(request, env, id);
}

export async function login(request, env) {
  const body = await bodyOf(request);
  const username = clean(body.id, 40).toLowerCase();
  const key = `${username}|${request.headers.get('CF-Connecting-IP')}`;
  // 10분 안에 10번 틀리면 잠깐 막음
  const failed = await env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE key = ?1 AND at > ?2').bind(key, later(-600)).first();
  if (failed.n >= 10) throw new Fail('여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.', 429);
  const user = await env.DB.prepare('SELECT * FROM users WHERE username = ?1').bind(username).first();
  if (!(await checkPassword(String(body.password ?? '').slice(0, 100), user?.pass))) {
    await env.DB.prepare('INSERT INTO failures VALUES (?1, ?2)').bind(key, now()).run();
    throw new Fail('아이디 또는 비밀번호가 달라요.', 401);
  }
  return newSession(request, env, user.id);
}

// ---------- Google 로그인 ----------
const RETURNS = ['https://sion-dev404.github.io/class-5-2/', 'http://localhost:5173/class-5-2/', 'io.github.siondev404.class52://login-callback'];
const callbackUrl = (request) => `${new URL(request.url).origin}/auth/google/callback`;
const remember = (env, key, value, seconds) => env.DB.prepare('INSERT INTO oauth VALUES (?1, ?2, ?3)').bind(key, JSON.stringify(value), later(seconds)).run();
async function take(env, key) {
  const row = await env.DB.prepare('DELETE FROM oauth WHERE key = ?1 AND expires_at > ?2 RETURNING value').bind(key, now()).first();
  return row ? JSON.parse(row.value) : null;
}

export async function googleStart(request, env) {
  const url = new URL(request.url);
  const back = url.searchParams.get('return');
  const challenge = url.searchParams.get('challenge');
  if (!RETURNS.includes(back) || !challenge) throw new Fail('잘못된 요청이에요.');
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return Response.redirect(`${back}?error=google_not_ready`, 302);
  const state = randomToken();
  await remember(env, `state:${state}`, { back, challenge }, 600);
  const query = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: callbackUrl(request), response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
  return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${query}`, 302);
}

export async function googleCallback(request, env) {
  const url = new URL(request.url);
  const state = await take(env, `state:${url.searchParams.get('state')}`);
  if (!state) return new Response('로그인 시간이 지났어요. 누리집에서 다시 눌러 주세요.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const fail = (reason) => Response.redirect(`${state.back}?error=${reason}`, 302);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ code: url.searchParams.get('code') ?? '', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: callbackUrl(request), grant_type: 'authorization_code' }),
  });
  const { id_token: idToken } = await res.json().catch(() => ({}));
  if (!res.ok || !idToken) return fail('google_failed');
  // Google 서버에서 직접 받은 토큰이라 내용만 읽음
  const bytes = Uint8Array.from(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const claims = JSON.parse(new TextDecoder().decode(bytes));
  if (claims.aud !== env.GOOGLE_CLIENT_ID || !claims.email_verified) return fail('google_failed');

  let user = await env.DB.prepare('SELECT id FROM users WHERE google_sub = ?1').bind(claims.sub).first();
  if (!user) {
    user = { id: crypto.randomUUID() };
    await insertUser(env, { id: user.id, username: `g_${user.id.replace(/-/g, '').slice(0, 12)}`, sub: claims.sub, email: clean(claims.email, 200), realName: clean(claims.name, 20) });
  }
  const code = randomToken();
  await remember(env, `code:${code}`, { userId: user.id, challenge: state.challenge }, 120);
  return Response.redirect(`${state.back}?code=${code}`, 302);
}

export async function googleExchange(request, env) {
  const { code, verifier } = await bodyOf(request);
  const saved = await take(env, `code:${code}`);
  if (!saved || (await sha256(String(verifier))) !== saved.challenge) throw new Fail('로그인을 다시 해 주세요.', 401);
  return newSession(request, env, saved.userId);
}

export async function completeSignup(request, env, user) {
  const body = await bodyOf(request);
  const username = clean(body.id, 40).toLowerCase();
  const realName = clean(body.name, 20);
  if (user.status !== 'pending') throw new Fail('이미 가입됐어요.');
  if (!USERNAME.test(username) || !realName || !body.privacyVersion) throw new Fail('아이디(영어 소문자·숫자·_ 2~30자)와 이름을 확인해 주세요.');
  if (await env.DB.prepare('SELECT 1 FROM users WHERE username = ?1 AND id <> ?2').bind(username, user.id).first()) throw new Fail('이미 있는 아이디예요.');
  await env.DB.prepare('UPDATE users SET username = ?1, real_name = ?2, privacy_agreed_at = ?3, privacy_version = ?4 WHERE id = ?5')
    .bind(username, realName, now(), clean(body.privacyVersion, 30), user.id)
    .run();
}
