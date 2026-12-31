// 시간표 일꾼 (Cloudflare Worker)
//   GET  /timetable : 시간표 보기 (승인된 학생과 관리자)
//   PUT  /timetable : 시간표 저장 (관리자) → D1
//   GET·POST·DELETE /chat : 단톡 (승인된 학생과 관리자)
//   POST /          : 사진·파일을 AI로 읽기 (관리자)
// 비밀 설정: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (wrangler secret put)
import { cleanRows, extract } from './extract.js';
import { chat } from './chat.js';

const ORIGINS = ['https://sion-dev404.github.io', 'http://localhost:5173', 'http://localhost:4173', 'https://localhost'];
const MAX_BYTES = 8 * 1024 * 1024;

// 로그인 토큰으로 Supabase에 물어봄: fn = is_admin(관리자인가) 또는 can_use(누리집을 쓸 수 있나)
async function allowed(request, env, fn) {
  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return false;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: authorization, 'Content-Type': 'application/json' },
    body: '{}',
  });
  return res.ok && (await res.json()) === true;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '';
    const headers = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
      Vary: 'Origin',
    };
    const reply = (body, status = 200) => Response.json(body, { status, headers });

    if (request.method === 'OPTIONS') return new Response(null, { headers });

    if (new URL(request.url).pathname === '/chat') {
      if (!(await allowed(request, env, 'can_use'))) return reply({ error: '볼 수 있는 권한이 없어요.' }, 403);
      return chat(request, env, reply);
    }

    if (new URL(request.url).pathname === '/timetable') {
      if (request.method === 'GET') {
        if (!(await allowed(request, env, 'can_use'))) return reply({ error: '볼 수 있는 권한이 없어요.' }, 403);
        const saved = await env.DB.prepare('SELECT rows, updated_at FROM timetable WHERE id = 1').first();
        return reply({ rows: saved ? JSON.parse(saved.rows) : [], updated_at: saved?.updated_at ?? null });
      }
      if (request.method !== 'PUT') return reply({ error: '잘못된 요청이에요.' }, 405);
      if (!(await allowed(request, env, 'is_admin'))) return reply({ error: '관리자만 쓸 수 있어요.' }, 403);
      const body = await request.json().catch(() => null);
      if (!Array.isArray(body?.rows)) return reply({ error: '시간표 모양이 잘못됐어요.' }, 400);
      await env.DB.prepare('INSERT INTO timetable (id, rows, updated_at) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET rows = ?1, updated_at = ?2')
        .bind(JSON.stringify(cleanRows(body.rows)), new Date().toISOString())
        .run();
      return reply({ ok: true });
    }

    if (request.method !== 'POST') return reply({ error: '잘못된 요청이에요.' }, 405);
    if (!(await allowed(request, env, 'is_admin'))) return reply({ error: '관리자만 쓸 수 있어요.' }, 403);
    if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BYTES * 1.5) return reply({ error: '파일이 너무 커요. 8MB 아래로 해 주세요.' }, 413);

    try {
      const form = await request.formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') return reply({ error: '파일을 골라 주세요.' }, 400);
      if (file.size > MAX_BYTES) return reply({ error: '파일이 너무 커요. 8MB 아래로 해 주세요.' }, 413);

      let input = { file, name: file.name };
      if (file.type.startsWith('image/')) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        input = { image: `data:${file.type};base64,${btoa(binary)}` };
      }
      return reply(await extract(env.AI, input));
    } catch (error) {
      console.error(error);
      return reply({ error: error.message || 'AI가 읽지 못했어요.' }, 500);
    }
  },
};
