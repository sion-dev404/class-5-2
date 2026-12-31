// 단톡 (우리 반 전체 대화). D1에 저장. 승인된 학생과 관리자만
const clean = (value) => String(value ?? '').replace(/\s+\n/g, '\n').trim().slice(0, 300);

// 로그인 토큰의 주인 (아이디·별명·역할)
async function whoAmI(authorization, env) {
  const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: authorization };
  const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers });
  if (!userRes.ok) return null;
  const { id } = await userRes.json();
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=username,nickname,role`, { headers });
  const profile = res.ok ? (await res.json())[0] : null;
  return profile ? { id, name: profile.nickname ?? profile.username, admin: profile.role === 'admin' } : null;
}

export async function chat(request, env, reply) {
  const me = await whoAmI(request.headers.get('Authorization') ?? '', env);
  if (!me) return reply({ error: '다시 로그인해 주세요.' }, 401);
  const url = new URL(request.url);

  if (request.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, user_id, name, admin, text, created_at FROM chat ORDER BY id DESC LIMIT 100').all();
    return reply({ messages: results.reverse().map(({ user_id, ...m }) => ({ ...m, mine: user_id === me.id })) });
  }

  if (request.method === 'POST') {
    const text = clean((await request.json().catch(() => null))?.text);
    if (!text) return reply({ error: '내용을 써 주세요.' }, 400);
    // 도배 막기: 1초에 하나
    const last = await env.DB.prepare('SELECT created_at FROM chat WHERE user_id = ?1 ORDER BY id DESC LIMIT 1').bind(me.id).first();
    if (last && Date.now() - Date.parse(last.created_at) < 1000) return reply({ error: '조금 천천히 보내 주세요.' }, 429);
    await env.DB.prepare('INSERT INTO chat (user_id, name, admin, text, created_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(me.id, me.name, me.admin ? 1 : 0, text, new Date().toISOString())
      .run();
    return reply({ ok: true });
  }

  if (request.method === 'DELETE') {
    const id = Number(url.searchParams.get('id'));
    // 내 말은 내가, 선생님은 모두 지울 수 있음
    await env.DB.prepare('DELETE FROM chat WHERE id = ?1 AND (?2 = 1 OR user_id = ?3)').bind(id, me.admin ? 1 : 0, me.id).run();
    return reply({ ok: true });
  }
  return reply({ error: '잘못된 요청이에요.' }, 405);
}
