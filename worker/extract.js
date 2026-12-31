// 시간표 사진·파일 → { days, rows } 로 바꾸기 (Cloudflare Workers AI)
export const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const DAYS = ['월', '화', '수', '목', '금'];

const PROMPT = `너는 초등학교 학급 시간표를 옮겨 적는 도우미야.
주어진 자료에 있는 주간 시간표를 아래 JSON 모양으로만 답해. 설명은 쓰지 마.
{"rows":[{"label":"1교시","time":"09:00~09:40","cells":["월 과목","화 과목","수 과목","목 과목","금 과목"]}]}
규칙: cells 는 반드시 5칸(월~금). 빈칸은 "". 시간이 안 적혀 있으면 time 은 "". 점심시간 줄이 있으면 그대로 한 줄로.
합쳐진 칸은 해당하는 모든 칸에 같은 과목을 써. 자료에 없는 것은 지어내지 마. 시간표가 없으면 {"rows":[]}.`;

const clean = (value, max) => String(value ?? '').trim().slice(0, max);

// 줄 수·글자 수를 정해진 만큼만 남김
export function cleanRows(list) {
  return (Array.isArray(list) ? list : []).slice(0, 12).map((row) => ({
    label: clean(row?.label, 20),
    time: clean(row?.time, 20),
    cells: DAYS.map((_, i) => clean(row?.cells?.[i], 30)),
  }));
}

export function parseTimetable(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('AI가 표 모양으로 답하지 않았어요. 다시 해 주세요.');
  let data;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error('AI 답을 읽지 못했어요. 다시 해 주세요.');
  }
  const rows = cleanRows(data.rows);
  if (!rows.length) throw new Error('시간표를 찾지 못했어요. 더 또렷한 사진으로 해 주세요.');
  return { rows };
}

async function ask(ai, content) {
  const result = await ai.run(MODEL, {
    messages: [{ role: 'user', content }],
    max_completion_tokens: 3000,
    temperature: 0,
    chat_template_kwargs: { enable_thinking: false },
  });
  return result?.choices?.[0]?.message?.content ?? result?.response ?? '';
}

// input: { image: 'data:image/...;base64,...' } 또는 { file: Blob, name }
export async function extract(ai, input) {
  if (input.image) {
    return parseTimetable(await ask(ai, [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: input.image } }]));
  }
  const converted = await ai.toMarkdown({ name: input.name, blob: input.file });
  if (converted.format === 'error' || !converted.data?.trim()) throw new Error('파일에서 글을 읽지 못했어요. 화면을 캡처해서 사진으로 올려 주세요.');
  return parseTimetable(await ask(ai, `${PROMPT}\n\n자료:\n${converted.data.slice(0, 20000)}`));
}
