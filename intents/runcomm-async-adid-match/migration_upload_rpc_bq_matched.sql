-- ⚠️ 운영 미적용 초안(2026-12-02). 적용은 찰스 승인 뒤 supabase-bizspring MCP 로 한 트랜잭션에서 한다.
-- 목적: 화면 업로드가 워커 직접 업로드(BigQuery 합집합 대조 → de_dmp_bq_matched_ads 동기화)로 바뀐 뒤에도
--       미리보기 · 추출 · 전송이 bsa 미러(de_dmp_audience, 약 1/9) 기준으로 되돌아가지 않게 한다.
-- 짝 PR: bizspring-inc/bizspring-python-workers (data-worker B-6d 동기화) · 이 레포 화면 전환
-- 적용 전 md5(운영 2026-12-02 조회):
--   dmp_extract_ads_ids        81bed7c48b20e338a6d24655d6c42b6f
--   dmp_upload_audience_count  bf1809a9a278684132c7a39bacef1ec6
--   dmp_match_uploaded_ads     94c501278f118de932b3d22ace219c0e
-- 색인: de_dmp_bq_matched_ads PK(session_id, ads_id) 가 있어 3)의 EXISTS 는 색인으로 찾는다(2026-12-02 확인).
-- 권한: CREATE OR REPLACE 라 기존 EXECUTE 권한을 그대로 둔다(이 파일은 권한을 바꾸지 않는다).

begin;

-- 1) 미리보기 비율: 미리보기 기준 모집단이 audience 큐브(bsa)이므로 비율의 분자는 bsa 와 겹치는 매칭 수.
--    업로드만 고른 경우 화면이 쓰도록 합집합 매칭 수(matched_union)를 함께 돌려준다.
CREATE OR REPLACE FUNCTION public.dmp_upload_audience_count(p_session_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM de_dmp_bq_matched_ads b WHERE b.session_id = p_session_id) THEN
      jsonb_build_object(
        'matched', (SELECT COUNT(*) FROM de_dmp_bq_matched_ads b
                    WHERE b.session_id = p_session_id AND b.matched_bsa),
        'matched_union', (SELECT COUNT(*) FROM de_dmp_bq_matched_ads b WHERE b.session_id = p_session_id),
        'total', (SELECT COUNT(*) FROM de_dmp_audience),
        'source', 'bq')
    ELSE
      jsonb_build_object(
        'matched', (SELECT COUNT(*) FROM de_dmp_uploaded_audience WHERE session_id = p_session_id AND matched = true),
        'total', (SELECT COUNT(*) FROM de_dmp_audience),
        'source', 'mirror')
  END
$function$;

-- 2) 옛 업로드 경로(/api/adid-upload)의 매칭 집계: 같은 세션의 BigQuery 결과가 있으면 그것을 쓴다.
--    (직접 업로드는 de_dmp_uploaded_audience 를 채우지 않으므로 이 분기는 옛 경로 세션에 BigQuery 결과가 함께 있을 때만 쓰인다.
--     그 경우가 아니면 total_uploaded 는 NULL 이다.)
CREATE OR REPLACE FUNCTION public.dmp_match_uploaded_ads(p_session_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total   int;
  v_matched int;
BEGIN
  IF EXISTS (SELECT 1 FROM de_dmp_bq_matched_ads b WHERE b.session_id = p_session_id) THEN
    SELECT COUNT(DISTINCT ads_id) INTO v_total
    FROM de_dmp_uploaded_audience WHERE session_id = p_session_id;
    SELECT COUNT(*) INTO v_matched FROM de_dmp_bq_matched_ads WHERE session_id = p_session_id;
    RETURN jsonb_build_object(
      'session_id',     p_session_id,
      'total_uploaded', NULLIF(v_total, 0),
      'matched',        v_matched,
      'match_rate',     CASE WHEN v_total > 0 THEN round(v_matched::numeric / v_total * 100, 1) END,
      'source',         'bq');
  END IF;

  UPDATE de_dmp_uploaded_audience u
  SET matched = true
  WHERE u.session_id = p_session_id
    AND EXISTS (SELECT 1 FROM de_dmp_audience a WHERE a.ads_id = u.ads_id);

  SELECT
    COUNT(DISTINCT ads_id),
    COUNT(DISTINCT CASE WHEN matched = true THEN ads_id END)
  INTO v_total, v_matched
  FROM de_dmp_uploaded_audience
  WHERE session_id = p_session_id;

  RETURN jsonb_build_object(
    'session_id',     p_session_id,
    'total_uploaded', v_total,
    'matched',        v_matched,
    'match_rate',     CASE WHEN v_total > 0
                        THEN round(v_matched::numeric / v_total * 100, 1)
                        ELSE 0 END,
    'source',         'mirror'
  );
END;
$function$;

-- 3) 추출(필터 + 업로드 조합): 업로드 소속 판정에 BigQuery 합집합 결과도 인정한다.
--    함수 본문 5.5천 자를 옮겨 적지 않고, 운영 정의의 md5 를 확인한 뒤 한 구절만 바꾼다.
DO $mig$
DECLARE
  d text := pg_get_functiondef('public.dmp_extract_ads_ids'::regproc);
  old_c text := E'    AND (p_upload_session IS NULL OR EXISTS (\n      SELECT 1 FROM de_dmp_uploaded_audience u\n      WHERE u.ads_id = a.ads_id AND u.session_id = p_upload_session AND u.matched = true))';
  new_c text := E'    AND (p_upload_session IS NULL OR EXISTS (\n      SELECT 1 FROM de_dmp_uploaded_audience u\n      WHERE u.ads_id = a.ads_id AND u.session_id = p_upload_session AND u.matched = true)\n      OR EXISTS (\n      SELECT 1 FROM de_dmp_bq_matched_ads b\n      WHERE b.ads_id = a.ads_id AND b.session_id = p_upload_session))';
BEGIN
  IF md5(d) <> '81bed7c48b20e338a6d24655d6c42b6f' THEN
    RAISE EXCEPTION 'dmp_extract_ads_ids 정의가 예상과 다르다: %', md5(d);
  END IF;
  IF (length(d) - length(replace(d, old_c, ''))) / length(old_c) <> 1 THEN
    RAISE EXCEPTION '바꿀 구절이 정확히 한 번 있지 않다';
  END IF;
  EXECUTE replace(d, old_c, new_c);
END
$mig$;

commit;
