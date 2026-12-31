// 시간표 읽기 일꾼 (Cloudflare Worker). 관리자만 쓸 수 있어요.
// 비밀 설정: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (wrangler secret put)
import { extract } from './extract.js';

const ORIGINS = ['https://sion-dev404.github.io', 'http://localhost:5173', 'http://localhost:4173', 'https://localhost'];
const MAX_BYTES = 8 * 1024 * 1024;

// 로그인 토큰으로 Supabase에 "이 사람이 관리자야?"를 물어봄
async function isAdmin(request, env) {
  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return false;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/is_admin`, {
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
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      Vary: 'Origin',
    };
    const reply = (body, status = 200) => Response.json(body, { status, headers });

    if (request.method === 'OPTIONS') return new Response(null, { headers });
    if (request.method !== 'POST') return reply({ error: '잘못된 요청이에요.' }, 405);
    if (!(await isAdmin(request, env))) return reply({ error: '관리자만 쓸 수 있어요.' }, 403);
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
