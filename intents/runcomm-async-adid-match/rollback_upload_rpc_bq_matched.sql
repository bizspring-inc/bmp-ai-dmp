-- 위 마이그를 되돌린다. 적용 직전 운영 정의(2026-12-02 조회)로 복원한다.
-- 1) 2) 는 동작이 같은 본문이며 공백 차이로 md5 는 원래 값과 다르다. 3) 은 md5 까지 원래 값으로 돌아간다.
begin;
CREATE OR REPLACE FUNCTION public.dmp_upload_audience_count(p_session_id text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'matched', (SELECT COUNT(*) FROM de_dmp_uploaded_audience WHERE session_id = p_session_id AND matched = true),
    'total', (SELECT COUNT(*) FROM de_dmp_audience)
  )
$function$;

CREATE OR REPLACE FUNCTION public.dmp_match_uploaded_ads(p_session_id text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_total   int;
  v_matched int;
BEGIN
  UPDATE de_dmp_uploaded_audience u
  SET matched = true
  WHERE u.session_id = p_session_id
    AND EXISTS (SELECT 1 FROM de_dmp_audience a WHERE a.ads_id = u.ads_id);
  SELECT COUNT(DISTINCT ads_id), COUNT(DISTINCT CASE WHEN matched = true THEN ads_id END)
  INTO v_total, v_matched FROM de_dmp_uploaded_audience WHERE session_id = p_session_id;
  RETURN jsonb_build_object('session_id', p_session_id, 'total_uploaded', v_total, 'matched', v_matched,
    'match_rate', CASE WHEN v_total > 0 THEN round(v_matched::numeric / v_total * 100, 1) ELSE 0 END);
END;
$function$;

DO $rb$
DECLARE
  d text := pg_get_functiondef('public.dmp_extract_ads_ids'::regproc);
  new_c text := E'    AND (p_upload_session IS NULL OR EXISTS (\n      SELECT 1 FROM de_dmp_uploaded_audience u\n      WHERE u.ads_id = a.ads_id AND u.session_id = p_upload_session AND u.matched = true)\n      OR EXISTS (\n      SELECT 1 FROM de_dmp_bq_matched_ads b\n      WHERE b.ads_id = a.ads_id AND b.session_id = p_upload_session))';
  old_c text := E'    AND (p_upload_session IS NULL OR EXISTS (\n      SELECT 1 FROM de_dmp_uploaded_audience u\n      WHERE u.ads_id = a.ads_id AND u.session_id = p_upload_session AND u.matched = true))';
BEGIN
  EXECUTE replace(d, new_c, old_c);
  IF md5(pg_get_functiondef('public.dmp_extract_ads_ids'::regproc)) <> '81bed7c48b20e338a6d24655d6c42b6f' THEN
    RAISE EXCEPTION '복원 뒤 md5 가 적용 전과 다르다';
  END IF;
END
$rb$;
commit;
