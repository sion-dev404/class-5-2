// 관리자: 학생 승인·실명·비밀번호·삭제·접속 기록
import { Fail, bodyOf, clean, hashPassword } from './lib.js';
import { publicUser } from './auth.js';
import { removePost } from './board.js';

export async function deleteUser(env, id) {
  const { results } = await env.DB.prepare('SELECT id FROM posts WHERE author_id = ?1').bind(id).all();
  for (const post of results) await removePost(env, post.id);
  await env.DB.batch(
    ['DELETE FROM comments WHERE author_id = ?1', 'DELETE FROM likes WHERE user_id = ?1', 'DELETE FROM chat WHERE user_id = ?1', 'DELETE FROM logs WHERE user_id = ?1', 'DELETE FROM sessions WHERE user_id = ?1', "DELETE FROM users WHERE id = ?1 AND role <> 'admin'"].map((sql) => env.DB.prepare(sql).bind(id)),
  );
}

export async function members(request, env, path, reply) {
  const [, id, sub] = path;
  const { method } = request;
  if (!id && method === 'GET') {
    const [users, logs] = await Promise.all([
      env.DB.prepare('SELECT * FROM users ORDER BY username').all(),
      env.DB.prepare('SELECT user_id, COUNT(*) AS count, MAX(created_at) AS last FROM logs GROUP BY user_id').all(),
    ]);
    return reply({ users: users.results.map((u) => ({ ...publicUser(u), created_at: u.created_at, privacy_version: u.privacy_version })), visits: logs.results });
  }
  if (sub === 'logs' && method === 'GET') {
    const { results } = await env.DB.prepare('SELECT ip, user_agent, created_at FROM logs WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 100').bind(id).all();
    return reply({ logs: results });
  }
  if (method === 'PUT') {
    const body = await bodyOf(request);
    if (body.status === 'approved') await env.DB.prepare("UPDATE users SET status = 'approved' WHERE id = ?1 AND privacy_agreed_at IS NOT NULL").bind(id).run();
    if (body.realName !== undefined) await env.DB.prepare('UPDATE users SET real_name = ?1 WHERE id = ?2').bind(clean(body.realName, 20) || null, id).run();
    if (body.password !== undefined) {
      if (String(body.password).length < 8) throw new Fail('비밀번호는 8자 이상이에요.');
      await env.DB.batch([
        env.DB.prepare("UPDATE users SET pass = ?1 WHERE id = ?2 AND role <> 'admin'").bind(await hashPassword(String(body.password).slice(0, 100)), id),
        env.DB.prepare("DELETE FROM sessions WHERE user_id = ?1 AND user_id IN (SELECT id FROM users WHERE role <> 'admin')").bind(id),
      ]);
    }
    return reply({ ok: true });
  }
  if (method === 'DELETE') {
    await deleteUser(env, id);
    return reply({ ok: true });
  }
  throw new Fail('잘못된 요청이에요.', 405);
}
