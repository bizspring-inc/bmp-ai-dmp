import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { newUploadSessionId, signUploadToken, UPLOAD_TOKEN_TTL_SEC } from "@/lib/uploadToken";

export const dynamic = "force-dynamic";

const WORKER = process.env.DATA_WORKER_URL || "https://data-worker-production-84d4.up.railway.app";

// 화면이 ADID 파일을 워커(Railway)에 직접 올리도록 단기 토큰을 발급한다.
// 서버 고정 키(DMP_MCP_API_KEY)는 브라우저에 내주지 않고, 그 키로 서명한 5분 토큰만 준다.
// 토큰에는 세션 ID(sid)가 묶여 있어 다른 세션에 쓸 수 없다(워커가 대조).
export async function POST(req: NextRequest) {
  const token = req.cookies.get("dmp_token")?.value;
  const user = token ? await verifyToken(token) : null;
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const secret = process.env.DMP_MCP_API_KEY || "";
  if (!secret) return NextResponse.json({ success: false, error: "Missing key" }, { status: 500 });

  const sessionId = newUploadSessionId();
  const uid = user.id != null ? String(user.id) : "";
  const uploadToken = signUploadToken(secret, {
    exp: Math.floor(Date.now() / 1000) + UPLOAD_TOKEN_TTL_SEC,
    sid: sessionId,
    ...(uid ? { uid } : {}),
  });

  return NextResponse.json({
    success: true,
    session_id: sessionId,
    token: uploadToken,
    expires_in: UPLOAD_TOKEN_TTL_SEC,
    upload_url: `${WORKER}/dmp/adid/upload-direct?session_id=${encodeURIComponent(sessionId)}`,
  });
}
