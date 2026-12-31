// 누리집 설정 (비밀 정보 없음)

export const CLASS_NAME = '5학년 2반';

// 로그인 아이디 → 내부용 이메일로 바꿀 때 붙이는 주소 (실제로 메일이 가지 않음)
export const ID_DOMAIN = 'class52.local';

// Supabase 접속 정보(URL, publishable 키)는 코드에 두지 않는다.
//   · 내 컴퓨터: .env.local (GitHub에 올라가지 않음)
//   · GitHub Pages: 저장소 Settings → Secrets and variables → Actions → Variables

// 시간표 사진을 AI로 읽는 Cloudflare Worker 주소 (공개해도 되는 값, 관리자만 쓸 수 있음)
export const TIMETABLE_WORKER_URL = 'https://class52-timetable.hangul-editor-cloud.workers.dev';
