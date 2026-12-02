import { createHmac, randomBytes } from "crypto";

// 워커(data-worker) verify_upload_token 과 같은 형식의 단기 업로드 토큰.
// 형식: "{base64url(JSON payload)}.{hmac_sha256_hex(payload_b64)}" — 서명 대상은 인코딩된 문자열 자체다.
export const UPLOAD_TOKEN_TTL_SEC = 300;

export function newUploadSessionId(now: number = Date.now()): string {
  return `upload_${now}_${randomBytes(16).toString("hex")}`;
}

export function signUploadToken(
  secret: string,
  payload: { exp: number; sid: string; uid?: string },
): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(payloadB64).digest("hex");
  return `${payloadB64}.${sig}`;
}
