# 작업지시서 — 런컴 대용량 ADID 비동기 대조 · 화면 대조 대상 교정

> 상태: 초안(작업지시서만. 구현 · DB · EF · data-worker 변경 없음)
> 승인: 찰스 2026-12-02 15:40 「런컴 비동기 대조 일감 · 화면 대조 대상 교정 작업지시서 진행 승인」(사람 결정 1 · 2 = 예)
> 상위 PLAN: KHub `b3417ade-2e5e-4af0-8779-049039c28e54` PLAN-bmp-ai-dmp-runcomm — DoD 1(대용량 업로드) · DoD 2(전체 모수 매칭). 조각 「B-6a 토큰발급 EF」 · 「B-6b/6c 프론트 전환」을 이 작업지시서가 이어받는다.
> 검토 근거: CLIENT_TIER1 검토(2026-12-02) · 아사나 1221065721933808 · 1221082215433440 · 아이디어 idea-runcomm-adid-matching-selfserve-20261129
> 소관: 티어2(MAP-REPO-TIER v0.2). 작성은 티어1 방(받은 방이 끝까지 맡는 원칙)

## 1. 왜

- 런컴은 2026-08-13 ~ 11-27 같은 메일 스레드로 ADID 대조를 10회 넘게 요청했다(원천 최대 약 382만 건, 결과 1.8만 ~ 63만 건). 매번 장연주 님이 BigQuery 로 대조해 결과 CSV 를 메일로 돌려준다.
- 화면 업로드는 3.5MB(약 10만 건)까지만 받는다. 이유는 Vercel 요청 본문 한도 4.5MB 다(`components/Dashboard.tsx` 검사, `app/api/adid-upload/route.ts`).
- 화면 업로드의 대조는 `dmp_match_uploaded_ads` 가 `de_dmp_audience`(bsa 미러 약 37만, 전체 모수 567만의 약 1/9)와만 한다. 미리보기 비율(`dmp_upload_audience_count`)도 같다.
- `dmp_extract_ads_ids` 에는 M3-a 분기(`de_dmp_bq_matched_ads` = BigQuery 합집합 대조 결과)가 있지만, 그 표를 채우는 자동 경로가 없다. 2026-12-02 기준 세션 1건 107,771 행(PLAN ④ 실측 때 수동 적재)뿐이다. 그래서 새 업로드는 모두 1/9 경로를 탄다.

## 2. 🧭 북극성 3줄

- User Outcome: 런컴 담당자가 크기와 관계없이 ADID 파일을 화면에 올리면, 담당자 손을 거치지 않고 전체 모수 기준 대조 결과를 받는다.
- One Thing: 원하는 결과 = 비동기 대조 일감 / 이번 작업 = 업로드 → BigQuery 대조 → 결과 링크 · 화면 대조 대상 교정 / 고객에게 달라지는 것 = 큰 파일 업로드, 화면 숫자가 담당자 결과와 같아짐 / 확인 증거 = 382만 건 원천으로 장연주 님 결과(632,941)와 같은 수
- Verified Result: 홍유라 과장이 10만 건을 넘는 파일 1건을 화면에서 올려 결과 CSV 를 직접 받고, 그 건수가 같은 파일의 BigQuery 직접 대조 건수와 같다.

## 3. DoD

1. 10만 건을 넘는 파일(시험 = 382만 행)을 화면에서 올릴 수 있다. 파일은 Vercel 함수를 거치지 않고 비공개 버킷에 바로 올라간다.
2. 대조는 BigQuery 에서 전체 모수(feature_adid ∪ bsa)와 하고, 결과를 `de_dmp_bq_matched_ads`(세션 단위)와 결과 CSV(비공개 버킷 `dmp-exports`, 서명 링크)로 남긴다.
3. 작업 상태(접수 · 대조 중 · 완료 · 실패)를 화면에서 볼 수 있고, 완료되면 결과 링크를 받는다.
4. 화면의 매칭 건수 · 미리보기 비율 · 추출(`dmp_extract_ads_ids`)이 모두 같은 대조 결과(BigQuery 합집합)를 쓴다. `de_dmp_audience` 단독 대조 경로가 남지 않는다.
5. 382만 행 원천 대조 건수가 장연주 님 08-21 결과(632,941)와 같거나, 다르면 그 이유(모수 갱신 시점 등)를 숫자로 설명한다.

## 4. 🚫 Non-goals

- 런컴 애드서버 API · 상용 전송 버튼 동작 변경(PLAN 공통 Non-goal)
- AI 오디언스 생성 로직(worker `/dmp/segment/explore`) 변경
- 큐브 비용 작업(PLAN-DMP-CUBE-BQ-COST) · 3D 계열 화면(구자훈 대표 소관)
- 업로드 표(`de_dmp_uploaded_audience`, 약 129만 행 · 450MB) 보존 기간 정리 — 별 결정
- 런컴 고지 메일 — 영업(홍유진 님) 소관. 10-22 「대용량은 별도 협의 대상인가」 질문 답변 포함

## 5. 불변식 (검증 등급 V1 — 집계 · 입력 파서)

1. 같은 파일을 두 번 올리면 대조 건수가 같고, 결과 ADID 집합도 같다(재실행 안전).
2. 결과 건수 ≤ 업로드 고유 ADID 수, 그리고 결과 ADID 는 모두 업로드 파일과 전체 모수 양쪽에 있다.
3. 파서는 형식이 맞지 않는 줄(빈 줄 · 8자 미만 · 16진수와 하이픈 외 문자)을 버리고 중복을 한 번만 센다. 줄 순서 · 쉼표 구분 · 줄바꿈(LF/CRLF)과 관계없이 같은 집합을 만든다.

속성 기반 시험: 파서 · 집계 함수에 무작위 입력 100건 이상(TypeScript fast-check 또는 Python Hypothesis). 반례는 축소한 최소 반례를 보고에 적는다.

## 6. 단계

| # | 단계 | 내용 | 바뀌는 곳 | 추정 |
|---|---|---|---|---|
| 1 | 업로드 | 서명 업로드 주소 발급(로그인 확인), 작업 행 생성(`de_dmp_adid_match_jobs` 신설 예정: id · 사용자 · 객체 경로 · 상태 · 건수 · 오류 · 시각), 화면 파일 선택 → 버킷 직접 업로드 | Next `app/api/*` · Supabase Storage · 표 1개(마이그 · 승인 필요) | 0.5~1일 |
| 2 | 대조 | data-worker 작업: 버킷 파일 → BigQuery 임시 표 불러오기 → feature_adid ∪ bsa 조인 → `de_dmp_bq_matched_ads` 적재 · 결과 CSV 를 `dmp-exports` 에 저장 → 작업 행 완료 | data-worker(별 레포) · BigQuery | 1.5~2일 |
| 3 | 결과 | 작업 상태 표시 · 서명 링크(10분, EF `dmp-target-export` download 모드와 같은 방식) · 완료 알림(화면) | Next 화면 | 1일 |
| 4 | 대조 시험 | 382만 행 원천(08-21 드라이브 파일)으로 건수 대조, 불변식 시험 | 시험 | 0.5~1일 |
| 5 | 화면 경로 교정 | `dmp_match_uploaded_ads` · `dmp_upload_audience_count` 가 BigQuery 대조 결과를 쓰도록 바꾸거나, 화면 업로드를 1~3단계 경로로 통일. 10만 건 이하 업로드도 같은 경로 | RPC 2개(마이그 · 승인 필요) · 화면 | 0.5~1일 |

합계 4~6일(추정). 2단계는 data-worker 레포 작업이라 그 레포의 규칙과 배포 절차를 따른다.

## 6-1. 착수 사전 확인 결과 (2026-12-02) — 단계 1~3 축소

data-worker 에 업로드 · 대조가 이미 있었다(`POST /dmp/adid/upload-direct` = 단기 서명 토큰 검증 → BigQuery `dmp_data.uploaded_audience` 적재 → feature_adid(최신 스냅샷) ∪ bsa_audience 합집합 대조, `GET /dmp/adid/session/{id}`). 그래서 새 표 · 버킷 · 비동기 큐를 만들지 않고 아래로 바꾼다.

| 조각 | 내용 | 위치 | 상태 |
|---|---|---|---|
| B-6d | 대조 직후 `de_dmp_bq_matched_ads` 세션 단위 동기화(지우고 다시 넣기 · 건수 대조) + 토큰 `sid` 대조 + 불변식 속성 시험(Hypothesis 150건) | bizspring-python-workers `data-worker` | 초안 PR #109 |
| B-6e | 토큰 발급 라우트 `/api/adid-upload-token`(로그인 · 5분 · 세션 묶음, 워커와 같은 HMAC 형식) + 화면 직접 업로드(3.5MB 제한 제거, 상한 200MB) | 이 레포 | 초안 PR |
| B-6f | RPC 2개가 BigQuery 결과를 먼저 쓰게 + `dmp_extract_ads_ids` 조합 필터의 업로드 소속에 BigQuery 결과 인정 | `migration_upload_rpc_bq_matched.sql`(운영 미적용) · `rollback_…sql` | 초안 |
| B-6g | 382만 행 원천으로 건수 대조(장연주 님 수작업 결과와 비교) | 시험 | 병합 · 배포 뒤 |

**적용 순서(필수)**: #109 병합 · Railway 배포 → 동기화 실측 → 마이그 적용 → 이 레포 PR 병합(Vercel). 순서를 바꾸면 필터 조합 미리보기 · 추출이 0이 된다. Vercel `DMP_MCP_API_KEY` 와 워커 키(env 또는 `de_admin_credentials.dmp_mcp_api_key`)가 같아야 한다.

⚠️ 남은 위험: 대조는 요청 한 번 안에서 끝난다(동기). 382만 행에서 Railway 요청 시간 한도를 넘는지 B-6g 에서 실측하고, 넘으면 그때 비동기로 바꾼다.

## 7. 게이트

- 표 신설 · RPC 변경 = 운영 DB(growthplatform) 변경 → 마이그 초안 PR 뒤 찰스 승인
- data-worker 배포 · Vercel main 병합(자동 배포) → 찰스 승인
- 런컴 실사용(Verified Result) → 영업 고지 뒤 홍유라 과장 실사용 1건

## 8. 확인할 것(착수 전)

- 장연주 님이 쓰는 BigQuery 대조 쿼리(대조 기준 · 결과 열)와 1회 처리 시간
- feature_adid · bsa 원천 표 위치와 크기(BigQuery 비용 추정 확정용)
- data-worker 에 비동기 작업(큐 또는 백그라운드 실행)이 이미 있는지
