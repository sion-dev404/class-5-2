// 단톡 (우리 반 전체 대화)
import { Fail, bodyOf, clean, now } from './lib.js';

export async function chat(request, env, me, reply) {
  const admin = me.role === 'admin' ? 1 : 0;
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, user_id, name, admin, text, created_at FROM chat ORDER BY id DESC LIMIT 100').all();
    return reply({ messages: results.reverse().map(({ user_id, ...m }) => ({ ...m, mine: user_id === me.id })) });
  }
  if (request.method === 'POST') {
    const text = clean((await bodyOf(request)).text, 300);
    if (!text) throw new Fail('내용을 써 주세요.');
    // 도배 막기: 1초에 하나
    const last = await env.DB.prepare('SELECT created_at FROM chat WHERE user_id = ?1 ORDER BY id DESC LIMIT 1').bind(me.id).first();
    if (last && Date.now() - Date.parse(last.created_at) < 1000) throw new Fail('조금 천천히 보내 주세요.', 429);
    await env.DB.prepare('INSERT INTO chat (user_id, name, admin, text, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(me.id, me.nickname ?? me.username, admin, text, now()).run();
    return reply({ ok: true });
  }
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM chat WHERE id = ?1 AND (?2 = 1 OR user_id = ?3)').bind(Number(new URL(request.url).searchParams.get('id')), admin, me.id).run();
    return reply({ ok: true });
  }
  throw new Fail('잘못된 요청이에요.', 405);
}
