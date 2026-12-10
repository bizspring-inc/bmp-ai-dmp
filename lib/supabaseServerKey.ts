// 🔒 서버 전용 Supabase 키 (app/api/* 에서만 import — 클라이언트 번들 금지)
// GP 보안 정리(2026-12-10 황홍순 이사 요청): GP 표를 공개용 키(anon)로 직접 부르지 않는다.
// 우선순위 = SUPABASE_SERVICE_ROLE_KEY(서버 전용) → 없으면 기존 SUPABASE_ANON_KEY(전환 기간 호환).
// Vercel 에 SUPABASE_SERVICE_ROLE_KEY 를 넣는 순간 4개 라우트가 서버 전용 키로 바뀐다. 롤백 = 그 환경변수 삭제.
export const SUPABASE_SERVER_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "";

