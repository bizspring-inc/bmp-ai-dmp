"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import AiExploreTab from "./AiExploreTab";
import useSWR from "swr";
import {
  PieChart, Pie, Cell, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from "recharts";
import {
  PARTNER_MAP, AGE_LABEL, AGE_ORDER, SIDO_LIST,
  REGION_DATA, INDUSTRY_DATA, SEOUL_SGG, fmt,
  categorize, SHOP_CAT_COLORS,
  type RegionRow, type IndustryRow, type SggRow
} from "@/lib/data";
import SpendingTab from "./SpendingTab";
import CardComparisonTab from "./CardComparisonTab";
import ExportHistoryTab from "./ExportHistoryTab";
import MediaPerformanceTab from "./MediaPerformanceTab";
import ShoppingProductsTab from "./ShoppingProductsTab";
import BehaviorPlaceholder from "./BehaviorPlaceholder";
import TransitSegment from "./TransitSegment";
import MembershipSegment from "./MembershipSegment";
import SystemMappingTab from "./SystemMappingTab";
import CartDrawer, { CartButton } from "./CartDrawer";
import TargetAudienceTab from "./TargetAudienceTab";
import HomeDashboard from "./HomeDashboard";
import { addToCart } from "@/lib/cart";
import { Tip, ForcedLabelTipBody } from "./Tip";
import { useOverrides } from "@/lib/labelOverrides";
import type { DmpUser } from "@/lib/auth";
import { P, tooltipStyle, tooltipCursor } from "@/lib/theme";
import { ThemeMenu } from "@/lib/ThemeContext";
import { DmpSidebar, TABS, TAB_LABEL, GROUP_LABEL, type TabId } from "./DmpSidebar";
import PersonaStudio from "./PersonaStudio";
import { type Persona, type PersonaFilters, savePersonas, mergePersonaFilters, syncPersonas, deletePersonaServer, segmentsToFilters } from "@/lib/persona";
import {
  CreditCard, TrainFront, Bus, Ticket, FlaskConical, ClipboardList,
  BarChart3, TrendingUp, Landmark, ShoppingCart, Sparkles, Send, Target,
  RotateCcw, RefreshCw, Package, MapPin, Wallet, Bot, Lightbulb, Smartphone,
  SlidersHorizontal, Rocket, Loader2, CheckCircle2, XCircle,
  Filter, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Users, MousePointerClick,
} from "lucide-react";

const SYSTEM_NAME = "RUNCOMM";   // 고객(시스템명) — 브레드크럼 중간 세그먼트

// 공통 데모그래픽 필터(성별/연령/지역)를 실제 소비하는 화면 (조사 결과 기반).
// 그 외 화면(AI탐색·전송이력·매체·카드사·쇼핑)은 자체 필터를 쓰므로 공통필터 비활성 표기.
const DEMO_TABS: string[] = ["card", "subway", "bus", "membership", "spending"];

// 오디언스 탐색 4화면 — 화면별 콘텐츠 헤더(제목·설명) 통일용 메타.
// 데이터종류는 다르지만 상단 제목/설명/액션 구성을 일관화한다.
const EXPLORE_TABS: string[] = ["card", "subway", "bus", "membership"];
const EXPLORE_META: Record<string, { title: string; desc: string }> = {
  card: { title: "카드 소비 오디언스", desc: "카드 결제 행동(업종·금액·매체·통신·결제)으로 1차 타겟 모수를 정제합니다." },
  subway: { title: "지하철 이동 오디언스", desc: "역별 승하차 이동 패턴으로 생활권·동선 기반 타겟을 정제합니다." },
  bus: { title: "버스 이동 오디언스", desc: "정류장·노선 이용 패턴으로 생활 반경 기반 타겟을 정제합니다." },
  membership: { title: "멤버십 이용 오디언스", desc: "제휴 멤버십 이용 행동으로 관심·소비 성향 기반 타겟을 정제합니다." },
};

const SEX_OPTIONS = [
  { id: "M", label: "남성" },
  { id: "F", label: "여성" },
  { id: "U", label: "알수없음" },
];

const fetcher = (url: string) => fetch(url).then(r => r.json());

/* ── Toggle Chip ── */
function ToggleChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{
      padding: "5px 13px", borderRadius: 20, fontSize: 11, fontWeight: active ? 700 : 400,
      cursor: "pointer", border: `1px solid ${active ? P.accent : P.border}`,
      transition: "all .15s", userSelect: "none",
      background: active ? P.glow : "transparent",
      color: active ? P.accent : P.sub
    }}>{label}</button>
  );
}

/* ── Removable Tag ── */
function Tag({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      padding: "4px 10px", borderRadius: 16, fontSize: 11, fontWeight: 600,
      background: P.glow, color: P.accent, border: `1px solid color-mix(in srgb, var(--accent) 20%, transparent)`
    }}>
      {label}
      <span onClick={onRemove} style={{ cursor: "pointer", fontSize: 13, lineHeight: 1, opacity: .7 }}>×</span>
    </span>
  );
}

/* ── Dropdown Multi-Select ── */
function DropdownMulti({ options, selected, onChange, placeholder, searchable }: {
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setQuery(""); } };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  useEffect(() => {
    if (open && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);
  const toggle = (v: string) => {
    onChange(selected.includes(v) ? selected.filter(x => x !== v) : [...selected, v]);
  };
  const available = options.filter(o => !selected.includes(o.value));
  // 검색 가능 여부: 명시 prop 우선, 미지정 시 전체 옵션 8개 이상이면 자동 활성
  const isSearchable = searchable ?? options.length >= 8;
  const q = query.trim().toLowerCase();
  // 한글 자모 검색 + 일반 contains 매칭
  const matchFn = (o: { value: string; label: string }) => {
    if (!q) return true;
    const label = o.label.toLowerCase();
    const value = o.value.toLowerCase();
    // 단순 contains 우선
    if (label.includes(q) || value.includes(q)) return true;
    // 한글 초성 검색 (ㄱㄴㅁ → 강남구 매칭)
    return matchChoseong(o.label, query.trim());
  };
  const filtered = available.filter(matchFn);
  // 전체선택/해제 — 현재 검색 필터링된 결과 한정으로 동작
  const selectAllFiltered = () => {
    const toAdd = filtered.map(o => o.value);
    if (toAdd.length === 0) return;
    onChange(Array.from(new Set([...selected, ...toAdd])));
  };
  const clearAll = () => onChange([]);
  // 8개 미만이면 카운터 노출 안 함 (UX 깔끔)
  const showCounter = options.length >= 8 || selected.length > 0;
  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block" }}>
      <button onClick={() => setOpen(!open)} style={{
        padding: "5px 12px", borderRadius: 20, fontSize: 11, cursor: "pointer",
        border: `1px dashed ${P.border}`, background: "transparent", color: P.sub,
        display: "flex", alignItems: "center", gap: 4
      }}>
        + {placeholder}
        {showCounter && (
          <span style={{ fontSize: 9, fontWeight: 700, color: selected.length > 0 ? P.accent : P.sub }}>
            ({selected.length}/{options.length})
          </span>
        )}
        <span style={{ fontSize: 9 }}>▾</span>
      </button>
      {open && (
        <div style={{
          position: "absolute", top: "100%", left: 0, marginTop: 4, zIndex: 50,
          background: P.card, border: `1px solid ${P.border}`, borderRadius: 10,
          boxShadow: "0 8px 30px rgba(0,0,0,.12)",
          minWidth: 240, padding: 4, display: "flex", flexDirection: "column"
        }}>
          {isSearchable && (
            <div style={{ padding: "6px 8px 4px 8px", borderBottom: `1px solid ${P.border}`, marginBottom: 4 }}>
              <input
                ref={inputRef}
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={`검색 (총 ${options.length}개${q ? `, ${filtered.length}건 일치` : ""})`}
                style={{
                  width: "100%", padding: "6px 8px", fontSize: 11,
                  border: `1px solid ${P.border}`, borderRadius: 6,
                  background: "transparent", color: P.text, outline: "none",
                  boxSizing: "border-box"
                }}
                onKeyDown={e => { if (e.key === "Escape") { setOpen(false); setQuery(""); } }}
              />
            </div>
          )}
          {/* 전체선택/해제 액션 바 */}
          {(available.length > 0 || selected.length > 0) && (
            <div style={{
              display: "flex", gap: 6, padding: "4px 8px 6px 8px",
              borderBottom: `1px solid ${P.border}`, marginBottom: 4,
              fontSize: 10, alignItems: "center"
            }}>
              {filtered.length > 0 && (
                <button
                  onClick={selectAllFiltered}
                  style={{
                    padding: "3px 8px", borderRadius: 4, border: `1px solid ${P.border}`,
                    background: "transparent", color: P.accent, cursor: "pointer",
                    fontSize: 10, fontWeight: 600
                  }}
                >
                  {q ? `+ 검색결과 ${filtered.length}개 전체선택` : `+ 전체선택 (${filtered.length})`}
                </button>
              )}
              {selected.length > 0 && (
                <button
                  onClick={clearAll}
                  style={{
                    padding: "3px 8px", borderRadius: 4, border: `1px solid ${P.border}`,
                    background: "transparent", color: P.sub, cursor: "pointer",
                    fontSize: 10
                  }}
                >
                  ✕ 전체해제 ({selected.length})
                </button>
              )}
              <span style={{ marginLeft: "auto", color: P.sub, fontSize: 9 }}>
                선택 {selected.length} / 전체 {options.length}
              </span>
            </div>
          )}
          <div style={{ maxHeight: 240, overflowY: "auto" }}>
            {filtered.length === 0 ? (
              <div style={{ padding: "10px 12px", fontSize: 11, color: P.sub, fontStyle: "italic", textAlign: "center" }}>
                {q ? `'${query}' 검색 결과 없음` : "선택 가능한 항목 없음"}
              </div>
            ) : (
              filtered.map(o => (
                <div key={o.value} onClick={() => toggle(o.value)} style={{
                  padding: "7px 12px", fontSize: 12, cursor: "pointer", borderRadius: 6, color: P.text
                }}
                  onMouseEnter={e => (e.currentTarget.style.background = P.glow)}
                  onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                >{o.label}</div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── 한글 초성 검색 매칭 (외부 lib 없이 자체 구현) ── */
const CHOSEONG_LIST = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function getChoseong(ch: string): string {
  const code = ch.charCodeAt(0);
  // 한글 음절 영역 (가 ~ 힣)
  if (code >= 0xAC00 && code <= 0xD7A3) {
    const idx = Math.floor((code - 0xAC00) / 588);
    return CHOSEONG_LIST[idx];
  }
  return ch;
}
function isChoseong(ch: string): boolean {
  return CHOSEONG_LIST.includes(ch);
}
function matchChoseong(text: string, query: string): boolean {
  if (!query) return true;
  // query가 모두 초성으로만 이뤄진 경우에만 초성 매칭
  if (!Array.from(query).every(isChoseong)) return false;
  const textChoseong = Array.from(text).map(getChoseong).join("");
  return textChoseong.includes(query);
}

/* ── Stat Card ── */
function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div style={{
      background: P.card, borderRadius: 10, padding: "14px 16px",
      border: `1px solid ${P.border}`, position: "relative", overflow: "hidden"
    }}>
      <div style={{ position: "absolute", top: 0, left: 0, width: 3, height: "100%", background: color || P.accent, borderRadius: "0 2px 2px 0" }} />
      <div style={{ fontSize: 10, color: P.sub, marginBottom: 6, fontWeight: 500 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: color || P.accent, letterSpacing: "-0.03em", lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: P.sub, marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

/* ── Static fallback ── */
function getStaticAgeSex(sidos: string[], sexes: string[], ages: string[]) {
  let d = REGION_DATA;
  if (sidos.length) d = d.filter(r => sidos.includes(r.s));
  if (sexes.length) d = d.filter(r => sexes.includes(r.x));
  if (ages.length) d = d.filter(r => ages.includes(r.a));
  const map: Record<string, { a: string; M: number; F: number; U: number }> = {};
  d.forEach(r => {
    if (!map[r.a]) map[r.a] = { a: r.a, M: 0, F: 0, U: 0 };
    if (r.x === "M") map[r.a].M += r.u;
    else if (r.x === "F") map[r.a].F += r.u;
    else map[r.a].U += r.u;
  });
  return AGE_ORDER.map(k => map[k] || { a: k, M: 0, F: 0, U: 0 });
}

function getStaticRegion(sidos: string[], sexes: string[], ages: string[]) {
  let d = REGION_DATA;
  if (sexes.length) d = d.filter(r => sexes.includes(r.x));
  if (ages.length) d = d.filter(r => ages.includes(r.a));
  const map: Record<string, number> = {};
  d.forEach(r => { map[r.s] = (map[r.s] || 0) + r.u; });
  return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([name, users]) => ({ name, users }));
}

// ═══════════════════════════════════════
// MAIN
// ═══════════════════════════════════════
// TODO(보안 백로그): anon key 하드코딩 — env 이관 대상 (기존 Dashboard.tsx:475 이슈와 동일 건)
const DMP_EXPORT_FN_URL = "/api/export"; // EF 직접 호출 금지 — 서버 프록시 경유(로그인 검증 + X-API-Key)
const SUPA_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export default function Dashboard({ user, onLogout }: { user: DmpUser; onLogout: () => void }) {
  const [sidos, setSidos] = useState<string[]>([]);
  const [sexes, setSexes] = useState<string[]>([]);
  const [ages, setAges] = useState<string[]>([]);
  const [majorCats, setMajorCats] = useState<string[]>([]);
  const [middleCats, setMiddleCats] = useState<string[]>([]);
  const [subCats, setSubCats] = useState<string[]>([]);
  const [sigoongus, setSigoongus] = useState<string[]>([]);
  const [eupmds, setEupmds] = useState<string[]>([]);
  const [amountFilters, setAmountFilters] = useState<string[]>([]);
  const [cardCompanies, setCardCompanies] = useState<string[]>([]);
  const [telecoms, setTelecoms] = useState<string[]>([]);
  const [mobileBrands, setMobileBrands] = useState<string[]>([]);
  const [audCats, setAudCats] = useState<string[]>([]);
  const [apprlMetric, setApprlMetric] = useState<"cnt"|"amt">("cnt");
  const [apprlPeriod, setApprlPeriod] = useState<"30"|"90"|"180"|"365">("90");
  const [apprlOper, setApprlOper] = useState<">="|"<="|"between">(">=");
  const [apprlValue, setApprlValue] = useState<string>("");
  const [apprlValue2, setApprlValue2] = useState<string>("");
  const [apprlValueC, setApprlValueC] = useState<string>("");   // 확정값(쿼리 트리거용 — onBlur/Enter)
  const [apprlValue2C, setApprlValue2C] = useState<string>("");
  const [uploadSession, setUploadSession] = useState<string | null>(null);
  const [uploadInfo, setUploadInfo] = useState<{ total: number; matched: number; rate: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);
  const [assistOpen, setAssistOpen] = useState(false);           // AI 타겟 도우미 통합 모달
  const [assistTab, setAssistTab] = useState<"analyze" | "find">("analyze");
  const [filterOpen, setFilterOpen] = useState(true);   // 필터 접기/펼치기 (기본 펼침)
  const [bcOpen, setBcOpen] = useState(false);           // 브레드크럼 메뉴 드롭다운
  const [sbCollapsed, setSbCollapsed] = useState(false); // 사이드바 접힘 (상단바 토글이 제어)
  useEffect(() => { try { setSbCollapsed(localStorage.getItem("dmp-sidebar-collapsed") === "1"); } catch {} }, []);
  const toggleSidebar = () => setSbCollapsed(c => { const n = !c; try { localStorage.setItem("dmp-sidebar-collapsed", n ? "1" : "0"); } catch {} return n; });

  /* ── 페르소나 (저장된 필터세트) ── */
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [personaIds, setPersonaIds] = useState<string[]>([]);   // 다중 선택
  useEffect(() => { syncPersonas().then(setPersonas); }, []);   // 서버 우선 + 로컬 폴백/이관
  // 선택 변경 → 합집합 필터를 화면 필터 상태에 적용 (해제 시 해당 필터 초기화)
  // list 인자: setState 직후 호출 시 stale closure 방지용 최신 목록 전달
  const applyPersonas = (ids: string[], list?: Persona[]) => {
    setPersonaIds(ids);
    const src = list || personas;
    const sel = src.filter(p => ids.includes(p.id));
    const m = mergePersonaFilters(sel);
    setSexes(m.sexes); setAges(m.ages); setSidos(m.sidos);
    setSigoongus([]); setEupmds([]);
    setMajorCats(m.majorCats); setMiddleCats([]); setSubCats([]);
    setAmountFilters(m.amountFilters); setCardCompanies(m.cardCompanies); setTelecoms(m.telecoms);
  };
  const togglePersona = (id: string) => applyPersonas(personaIds.includes(id) ? personaIds.filter(x => x !== id) : [...personaIds, id]);
  // AI 타겟 도우미 추천 → 화면 필터로 적용 (모달 닫고 카드 탭으로)
  const applyRecFilters = (m: PersonaFilters) => {
    setPersonaIds([]);
    setSexes(m.sexes); setAges(m.ages); setSidos(m.sidos);
    setSigoongus([]); setEupmds([]);
    setMajorCats(m.majorCats); setMiddleCats([]); setSubCats([]);
    setAmountFilters(m.amountFilters); setCardCompanies(m.cardCompanies); setTelecoms(m.telecoms);
  };
  const removePersona = (id: string) => {
    const next = personas.filter(p => p.id !== id);
    setPersonas(next); savePersonas(next);
    void deletePersonaServer(id);   // 서버 동기 삭제 (fire-and-forget)
    if (personaIds.includes(id)) applyPersonas(personaIds.filter(x => x !== id), next);
  };
  const [campaignText, setCampaignText] = useState("");
  const [campaignLoading, setCampaignLoading] = useState(false);
  const [campaignResult, setCampaignResult] = useState<any>(null);
  const [tab, setTab] = useState<TabId>("home");
  const isAdmin = user.role === "admin";
  const demoActive = DEMO_TABS.includes(tab);   // 공통 데모그래픽 필터 활성 화면 여부
  const exploreTab = EXPLORE_TABS.includes(tab);   // 오디언스 탐색 4화면 여부 (헤더·액션 통일)

  // 브레드크럼 메뉴 드롭다운 — 외부 클릭 닫기
  useEffect(() => {
    if (!bcOpen) return;
    const h = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.("[data-bc-menu]")) setBcOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [bcOpen]);

  /* month range filter */
  const [ymPreset, setYmPreset] = useState<number>(12);
  const [ymCustomFrom, setYmCustomFrom] = useState("");
  const [ymCustomTo, setYmCustomTo] = useState("");
  const [useYmCustom, setUseYmCustom] = useState(false);

  const ymFrom = useYmCustom && ymCustomFrom ? ymCustomFrom : ymPreset > 0 ? (() => { const d = new Date(); d.setMonth(d.getMonth() - ymPreset); return d.toISOString().slice(0, 7); })() : undefined;
  const ymTo = useYmCustom && ymCustomTo ? ymCustomTo : ymPreset > 0 ? new Date().toISOString().slice(0, 7) : undefined;

  const [exportOpen, setExportOpen] = useState(false);
  const [exportName, setExportName] = useState("");
  const [exportMemo, setExportMemo] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<any>(null);
  const [exportSource, setExportSource] = useState<"filter" | "audience">("filter");
  const [audienceTable, setAudienceTable] = useState("response_cat_a_audience");
  // 퀵 AI 오디언스로 실제 생성된 테이블 목록 (전송 모달 AI 소스에 병합)
  const [aiTables, setAiTables] = useState<{ table: string; label: string }[]>([]);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/ai-explore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "list" }) });
        const d = await res.json();
        if (alive) setAiTables((d.requests || []).filter((h: any) => h.result_table).map((h: any) => ({ table: h.result_table, label: `${(h.query_text || h.result_table).slice(0, 28)} (${h.est_rows ? fmt(Number(h.est_rows)) + "명" : "?"})` })));
      } catch { /* noop */ }
    })();
    return () => { alive = false; };
  }, []);
  const [shopCats, setShopCats] = useState<string[]>([]);

  /* categories */
  const { data: catData } = useSWR("/api/categories", fetcher, { revalidateOnFocus: false, dedupingInterval: 300000 });
  const categories: { major: string; codeCount: number; middles: { middle: string; codeCount: number }[] }[] = catData?.success ? catData.data : [];
  const availableMiddles = useMemo(() => {
    if (!majorCats.length) return [];
    const mids: { middle: string; codeCount: number }[] = [];
    majorCats.forEach(mc => { const c = categories.find(x => x.major === mc); if (c) mids.push(...c.middles); });
    return mids;
  }, [majorCats, categories]);

  /* ── cascading options (안주현 5/11 요청 반영) ── */
  // 시군구: 시도 선택 시
  const sigoongQuery = sidos.length === 1 ? `?sido=${encodeURIComponent(sidos[0])}` : "";
  const { data: sigoongData } = useSWR(
    sidos.length === 1 ? `/api/segment-options/sigoongu${sigoongQuery}` : null,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 600000 }
  );
  const sigoongOptions: { sigoongu_nm: string; user_count: number }[] = sigoongData?.success ? sigoongData.data : [];

  // 읍면동: 시군구 선택 시
  const eupmdQuery = sidos.length === 1 && sigoongus.length === 1
    ? `?sido=${encodeURIComponent(sidos[0])}&sigoongu=${encodeURIComponent(sigoongus[0])}`
    : "";
  const { data: eupmdData } = useSWR(
    sidos.length === 1 && sigoongus.length === 1 ? `/api/segment-options/eupmeuandong${eupmdQuery}` : null,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 600000 }
  );
  const eupmdOptions: { eupmeuandong_nm: string; user_count: number }[] = eupmdData?.success ? eupmdData.data : [];

  // 소분류: 중분류 선택 시
  const subQuery = middleCats.length === 1
    ? `?middle=${encodeURIComponent(middleCats[0])}${majorCats.length === 1 ? `&major=${encodeURIComponent(majorCats[0])}` : ""}`
    : "";
  const { data: subData } = useSWR(
    middleCats.length === 1 ? `/api/segment-options/subcategory${subQuery}` : null,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 600000 }
  );
  const subOptions: { subcategory: string; sub_code: number }[] = subData?.success ? subData.data : [];

  // 업종코드 → DB 정본 라벨(de_dmp_category_code) 전체 맵. 하드코딩(PARTNER_MAP=강제지정분류) 라벨의
  // 툴팁에서 "DB상 라벨"을 함께 노출해 비교하기 위한 용도. 전체 소분류 1회 조회 후 캐시.
  const { data: allSubData } = useSWR(
    "/api/segment-options/subcategory",
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 600000 }
  );
  const dbLabelMap = useMemo(() => {
    const m: Record<string, string> = {};
    if (allSubData?.success) {
      for (const r of allSubData.data as { subcategory: string; sub_code: number }[]) m[String(r.sub_code)] = r.subcategory;
    }
    return m;
  }, [allSubData]);
  // 시스템관리에서 지정한 강제 라벨 오버라이드(DB 영속) — 업종 라벨 표기에 우선 적용.
  const industryOverrides = useOverrides("industry");

  /* dashboard API */
  function buildUrl() {
    const p = new URLSearchParams();
    if (sidos.length) p.set("sido", sidos.join(","));
    if (sexes.length) p.set("sex", sexes.join(","));
    if (ages.length) p.set("age", ages.join(","));
    if (ymFrom) p.set("ym_from", ymFrom);
    if (ymTo) p.set("ym_to", ymTo);
    if (majorCats.length) p.set("cat1", majorCats.join(","));
    if (middleCats.length) p.set("cat2", middleCats.join(","));
    if (subCats.length) p.set("cat3", subCats.join(","));
    const qs = p.toString();
    return `/api/dashboard${qs ? "?" + qs : ""}`;
  }
  const url = buildUrl();
  const { data: apiData, isLoading, error } = useSWR(url, fetcher, { revalidateOnFocus: false, dedupingInterval: 60000, keepPreviousData: true });
  const isLive = apiData?.success === true;
  const api = apiData?.data;
  const meta = apiData?.meta;

  /* segment preview */
  const anyFilter = sidos.length > 0 || sigoongus.length > 0 || eupmds.length > 0 || sexes.length > 0 || ages.length > 0 || majorCats.length > 0 || middleCats.length > 0 || subCats.length > 0 || shopCats.length > 0 || amountFilters.length > 0 || cardCompanies.length > 0 || telecoms.length > 0 || mobileBrands.length > 0 || audCats.length > 0 || (!!apprlValueC && tab === "card") || !!uploadSession;
  const commitApprl = () => { setApprlValueC(apprlValue); setApprlValue2C(apprlValue2); };
  const segKey = `${sidos}|${sigoongus}|${eupmds}|${sexes}|${ages}|${majorCats}|${middleCats}|${subCats}|${shopCats}|${amountFilters}|${cardCompanies}|${telecoms}|${mobileBrands}|${audCats}|${apprlMetric}${apprlPeriod}${apprlOper}${apprlValueC}-${apprlValue2C}|${uploadSession || ""}`;
  const { data: segData, isLoading: segLoading, isValidating: segValidating } = useSWR(
    anyFilter ? `/api/segment-preview#${segKey}` : null,
    async () => {
      const segs: { seg: string; value: string | string[] | number; period?: string; oper?: string; value2?: number }[] = [];
      if (sexes.length) segs.push({ seg: "gender", value: sexes.length === 1 ? sexes[0] : sexes });
      if (ages.length) segs.push({ seg: "age", value: ages.length === 1 ? ages[0] : ages });
      if (sidos.length) segs.push({ seg: "region", value: sidos.length === 1 ? sidos[0] : sidos });
      if (sigoongus.length) segs.push({ seg: "city", value: sigoongus.length === 1 ? sigoongus[0] : sigoongus });
      if (eupmds.length) segs.push({ seg: "district", value: eupmds.length === 1 ? eupmds[0] : eupmds });
      if (tab === "card") {
        if (subCats.length) segs.push({ seg: "subcategory", value: subCats.length === 1 ? subCats[0] : subCats });
        else if (middleCats.length) segs.push({ seg: "middle_category", value: middleCats.length === 1 ? middleCats[0] : middleCats });
        else if (majorCats.length) segs.push({ seg: "major_category", value: majorCats.length === 1 ? majorCats[0] : majorCats });
      }
      if (amountFilters.length) segs.push({ seg: "amount", value: amountFilters.length === 1 ? amountFilters[0] : amountFilters });
      if (cardCompanies.length) segs.push({ seg: "card_company", value: cardCompanies.length === 1 ? cardCompanies[0] : cardCompanies });
      if (telecoms.length) segs.push({ seg: "telecom", value: telecoms.length === 1 ? telecoms[0] : telecoms });
    if (mobileBrands.length) segs.push({ seg: "mobile_brand", value: mobileBrands.length === 1 ? mobileBrands[0] : mobileBrands });
      if (audCats.length) segs.push({ seg: "cat1", value: audCats.length === 1 ? audCats[0] : audCats });
      if (apprlValueC && tab === "card") segs.push({ seg: apprlMetric === "cnt" ? "apprl_cnt" : "apprl_amt", period: apprlPeriod, oper: apprlOper, value: Number(apprlValueC), ...(apprlOper === "between" ? { value2: Number(apprlValue2C || apprlValueC) } : {}) });
      const reqBody: any = { segments: segs };
      if (shopCats.length) reqBody.shop_category = shopCats.join(",");
      if (uploadSession) reqBody.upload_session = uploadSession;
      const res = await fetch("/api/segment-preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(reqBody) });
      return res.json();
    },
    { revalidateOnFocus: false, dedupingInterval: 15000, keepPreviousData: true }
  );
  const segEstimate = segData?.success ? segData.data : null;

  /* shopping categories for audience tab */
  const { data: shopData } = useSWR(

    tab === "card" ? "/api/shopping?days=7" : null,
    fetcher, { revalidateOnFocus: false, dedupingInterval: 120000, keepPreviousData: true }
  );
  const shopCategories = useMemo(() => {
    if (!shopData?.success || !shopData.top_products) return [];
    const catMap: Record<string, { cnt: number; revenue: number }> = {};
    for (const p of shopData.top_products) {
      const { major } = categorize(p.title);
      if (!catMap[major]) catMap[major] = { cnt: 0, revenue: 0 };
      catMap[major].cnt += p.cnt;
      catMap[major].revenue += p.revenue;
    }
    return Object.entries(catMap)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.cnt - a.cnt);
  }, [shopData]);

  const { data: amountData } = useSWR(
    tab === "card" ? "/api/amount-bucket" : null,
    fetcher, { revalidateOnFocus: false, dedupingInterval: 120000, keepPreviousData: true }
  );
  const amountBuckets: { bucket: string; label: string; ads_count: number; txn_count: number; total_amt: number }[] = Array.isArray(amountData) ? amountData : [];

  const { data: adEngData } = useSWR(
    tab === "card" ? "/api/ad-engagement" : null,
    fetcher, { revalidateOnFocus: false, dedupingInterval: 120000, keepPreviousData: true }
  );
  const adHourly: { hr: number; users: number; imps: number; clicks: number }[] = adEngData?.hourly || [];
  const adOs: { os: string; users: number; imps: number; clicks: number }[] = adEngData?.os || [];

  /* export */
  // 금액구간(이산 버킷) → EF apprl(연속 조건) 변환
  // 기본값: metric=amt(승인금액) / period=90일 (③-a, 2026-08-13 확정)
  // 다중 선택은 RPC가 단일 조건만 수용 → 선택 버킷의 최소~최대 범위로 병합 (비연속 선택 시 사이 구간 포함)
  const AMOUNT_RANGE: Record<string, [number, number | null]> = {
    under_5k: [0, 5000], "5k_10k": [5000, 10000], "10k_30k": [10000, 30000],
    "30k_50k": [30000, 50000], "50k_100k": [50000, 100000], "100k_300k": [100000, 300000],
    over_300k: [300000, null],
  };
  const amountToApprl = (list?: string[]): string | undefined => {
    const rs = (list || []).map(b => AMOUNT_RANGE[b]).filter(Boolean);
    if (!rs.length) return undefined;
    const lo = Math.min(...rs.map(r => r[0]));
    const openEnded = rs.some(r => r[1] === null);
    const base = { metric: "amt", period: "90" };
    if (openEnded) { if (lo === 0) return undefined; return JSON.stringify({ ...base, oper: ">=", value: lo }); }  // 전 구간 선택 = 조건 없음
    const hi = Math.max(...rs.map(r => r[1] as number));
    if (lo === 0) return JSON.stringify({ ...base, oper: "<=", value: hi });
    return JSON.stringify({ ...base, oper: "between", value: lo, value2: hi });
  };
  // 선택 버킷이 연속인지 판정 (비연속 시 사용자에게 병합 사실을 고지)
  const AMOUNT_ORDER = ["under_5k", "5k_10k", "10k_30k", "30k_50k", "50k_100k", "100k_300k", "over_300k"];
  const isAmountContiguous = (list?: string[]): boolean => {
    const idx = (list || []).map(b => AMOUNT_ORDER.indexOf(b)).filter(i => i >= 0).sort((a, b) => a - b);
    return idx.length <= 1 || idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  };

  // EF(dmp-target-export) 전송용 평탄 필터 — 현재 화면 필터 상태 스냅샷 (전송·카트 담기 공용)
  const buildEfFilters = (): Record<string, string> => {
    const filters: Record<string, string> = {};
    if (sexes.length) filters.sex = sexes.join(",");
    if (ages.length) filters.age_group = ages.join(",");
    if (sidos.length) filters.region = sidos.join(",");
    if (sigoongus.length) filters.city = sigoongus.join(",");
    if (eupmds.length) filters.district = eupmds.join(",");
    if (subCats.length) filters.subcategory = subCats.join(",");
    else if (middleCats.length) filters.middle_category = middleCats.join(",");
    else if (majorCats.length) filters.major_category = majorCats.join(",");
    if (shopCats.length) filters.shop_category = shopCats.join(",");
    if (uploadSession) filters.upload_session = uploadSession;
    if (audCats.length) filters.cat1 = audCats.join(",");
    if (apprlValueC && tab === "card") filters.apprl = JSON.stringify({ metric: apprlMetric, period: apprlPeriod, oper: apprlOper, value: Number(apprlValueC), ...(apprlOper === "between" ? { value2: Number(apprlValue2C || apprlValueC) } : {}) });
    else { const a = amountToApprl(amountFilters); if (a) filters.apprl = a; }  // 카드탭 직접입력이 우선, 없을 때만 금액구간 변환
    return filters;
  };

  /* ── 오디언스 카트: 담기 액션 ── */
  const [cartOpen, setCartOpen] = useState(false);
  const [cartToast, setCartToast] = useState("");
  const toastCart = (msg: string) => { setCartToast(msg); setTimeout(() => setCartToast(""), 2200); };

  // ① 현재 화면 필터 조건 담기 (카드 탭 — EF 추출 가능 조건만)
  const addCurrentToCart = (name?: string) => {
    const filters = buildEfFilters();
    if (!Object.keys(filters).length) { toastCart("담을 필터 조건이 없습니다"); return false; }
    const dropped: string[] = [];
    if (amountFilters.length && !filters.apprl) dropped.push("금액구간");
    else if (amountFilters.length && !isAmountContiguous(amountFilters)) dropped.push("금액구간(비연속 선택 → 최소~최대 범위로 병합)");
    if (cardCompanies.length) dropped.push("카드사");
    if (telecoms.length) dropped.push("통신사");
    if (mobileBrands.length) dropped.push("단말브랜드");
    // 교통·멤버십 화면 고유 조건은 ADID 추출(EF) 미지원 → 담기는 성별·연령·지역만 반영(정직 표기)
    if (tab === "subway" || tab === "bus") dropped.push("역·노선(탐색 전용)");
    if (tab === "membership") dropped.push("가맹점·적립앱·요일·금액(탐색 전용)");
    addToCart({
      type: "filter",
      label: (name && name.trim()) ? name.trim().slice(0, 80) : `현재 조건 (${TAB_LABEL[tab as TabId]})`,
      summary: filterParts.join(" · ") || "조건 없음",
      sourceTab: tab,
      filters,
      estimated: segEstimate?.estimated_audience ?? null,
      dropped: dropped.length ? dropped : undefined,
    });
    toastCart("카트에 담았습니다");
    return true;
  };
  // 오디언스 담기 미니폼 — 담기 전 이름 지정
  const [cartFormOpen, setCartFormOpen] = useState(false);
  const [cartName, setCartName] = useState("");
  const openCartForm = () => {
    if (!Object.keys(buildEfFilters()).length) { toastCart("담을 필터 조건이 없습니다"); return; }
    setCartName(`${EXPLORE_META[tab]?.title || TAB_LABEL[tab as TabId]} · ${filterParts.join(" · ") || "전체"}`.slice(0, 80));
    setCartFormOpen(true);
  };
  const confirmAddToCart = () => { if (addCurrentToCart(cartName)) setCartFormOpen(false); };

  // ② 페르소나 담기 — 담는 시점 필터를 EF 스키마로 동결 (참조 + 사본)
  const addPersonaToCart = (p: Persona) => {
    const f = p.filters;
    const filters: Record<string, string> = {};
    if (f.sexes?.length) filters.sex = f.sexes.join(",");
    if (f.ages?.length) filters.age_group = f.ages.join(",");
    if (f.sidos?.length) filters.region = f.sidos.join(",");
    if (f.majorCats?.length) filters.major_category = f.majorCats.join(",");
    { const a = amountToApprl(f.amountFilters); if (a) filters.apprl = a; }
    if (!Object.keys(filters).length) { toastCart("EF 추출 가능한 조건이 없는 페르소나입니다"); return; }
    const dropped: string[] = [];
    if (f.amountFilters?.length && !filters.apprl) dropped.push("금액구간");
    else if (f.amountFilters?.length && !isAmountContiguous(f.amountFilters)) dropped.push("금액구간(비연속 선택 → 최소~최대 범위로 병합)");
    if (f.cardCompanies?.length) dropped.push("카드사");
    if (f.telecoms?.length) dropped.push("통신사");
    addToCart({
      type: "persona", label: p.name, summary: p.filterSummary, sourceTab: tab,
      filters, personaId: p.id, estimated: p.estimated ?? null,
      dropped: dropped.length ? dropped : undefined,
    });
    toastCart(`"${p.name}" 페르소나를 담았습니다`);
  };

  const handleExport = async (env: "dev" | "prod") => {
    const datePart = new Date().toISOString().slice(2,10).replace(/-/g,"");
    const name = exportName.trim() || (exportSource === "audience"
      ? `DMP_${datePart}_AI_${audienceTable.replace(/_audience$/, "")}`
      : `DMP_${datePart}${filterParts.length ? "_" + filterParts.join("_") : ""}`);
    setExporting(true); setExportResult(null);
    if (exportSource === "audience") {
      try {
        const resp = await fetch(DMP_EXPORT_FN_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${SUPA_ANON_KEY}` },
          body: JSON.stringify({ segment_name: name, bq_audience_table: audienceTable, env }),
        });
        setExportResult(await resp.json());
      } catch (e: any) { setExportResult({ success: false, error: e.message }); }
      finally { setExporting(false); }
      return;
    }
    try {
      const filters = buildEfFilters();
      const resp = await fetch(DMP_EXPORT_FN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${SUPA_ANON_KEY}` },
        body: JSON.stringify({ segment_name: name, filters, env }),
      });
      setExportResult(await resp.json());
    } catch (e: any) { setExportResult({ success: false, error: e.message }); }
    finally { setExporting(false); }
  };

  // 전송 결과를 이력에 저장
  useEffect(() => {
    if (!exportResult || !exportResult.success) return;
    const saveHistory = async () => {
      try {
        await fetch("/api/exports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            segment_name: exportName.trim() || (exportSource === "audience"
              ? `DMP_${new Date().toISOString().slice(2,10).replace(/-/g,"")}_AI_${audienceTable.replace(/_audience$/, "")}`
              : `DMP_${new Date().toISOString().slice(2,10).replace(/-/g,"")}${filterParts.length ? "_" + filterParts.join("_") : ""}`),
            filters: (() => {
              const f: Record<string, string> = {};
              if (exportSource === "audience") { f.bq_audience_table = audienceTable; return f; }
              if (sexes.length) f.sex = sexes.join(",");
              if (ages.length) f.age_group = ages.join(",");
              if (sidos.length) f.region = sidos.join(",");
              if (sigoongus.length) f.city = sigoongus.join(",");
              if (eupmds.length) f.district = eupmds.join(",");
              if (subCats.length) f.subcategory = subCats.join(",");
              else if (middleCats.length) f.middle_category = middleCats.join(",");
              else if (majorCats.length) f.major_category = majorCats.join(",");
              if (shopCats.length) f.shop_category = shopCats.join(",");
              if (amountFilters.length) f.amount_bucket = amountFilters.join(",");
              if (uploadSession) f.upload_session = uploadSession;
              if (cardCompanies.length) f.card_company = cardCompanies.join(",");
              if (telecoms.length) f.telecom = telecoms.join(",");
              if (mobileBrands.length) f.mobile_brand = mobileBrands.join(",");
              if (audCats.length) f.cat1 = audCats.join(",");
              if (apprlValueC && tab === "card") f.apprl = JSON.stringify({ metric: apprlMetric, period: apprlPeriod, oper: apprlOper, value: Number(apprlValueC), ...(apprlOper === "between" ? { value2: Number(apprlValue2C || apprlValueC) } : {}) });
              return f;
            })(),
            audience_count: exportResult.data?.ads_id_count || 0,
            env: exportResult.data?.env || "dev",
            runcomm_target_id: exportResult.data?.runcomm_target_id || null,
            status: "success",
            memo: exportMemo,
            response_data: exportResult,
          }),
        });
      } catch {}
    };
    saveHistory();
  }, [exportResult]);

  const reset = () => { setSidos([]); setSigoongus([]); setEupmds([]); setSexes([]); setAges([]); setMajorCats([]); setMiddleCats([]); setSubCats([]); setShopCats([]); setAmountFilters([]); setCardCompanies([]); setTelecoms([]); setUploadSession(null); setUploadInfo(null); setYmPreset(12); setUseYmCustom(false); setYmCustomFrom(""); setYmCustomTo(""); };

  /* chart data */
  const ageChart = useMemo(() => {
    if (!isLive || !api?.age_sex) return getStaticAgeSex(sidos, sexes, ages);
    const map: Record<string, { a: string; M: number; F: number; U: number }> = {};
    (api.age_sex as { a: string; x: string; u: number }[]).forEach(r => {
      if (!map[r.a]) map[r.a] = { a: r.a, M: 0, F: 0, U: 0 };
      if (r.x === "M") map[r.a].M += r.u; else if (r.x === "F") map[r.a].F += r.u; else map[r.a].U += r.u;
    });
    return AGE_ORDER.map(k => map[k] || { a: k, M: 0, F: 0, U: 0 });
  }, [isLive, api, sidos, sexes, ages]);
  const industryData = useMemo(() => (!isLive || !api?.industry) ? INDUSTRY_DATA : api.industry as { code: string; users: number }[], [isLive, api]);
  const regionRank = useMemo(() => (!isLive || !api?.region) ? getStaticRegion(sidos, sexes, ages) : api.region as { name: string; users: number }[], [isLive, api, sidos, sexes, ages]);

  let mT = 0, fT = 0, uT = 0;
  if (isLive && api?.summary) { mT = api.summary.male || 0; fT = api.summary.female || 0; uT = api.summary.unknown_sex || 0; }
  else { ageChart.forEach(r => { mT += r.M; fT += r.F; uT += r.U; }); }
  const total = mT + fT + uT;
  const showU = sexes.includes("U") || (!sexes.length && uT > 0);
  const pieData = [{ name: "남성", value: mT, c: P.m }, { name: "여성", value: fT, c: P.f }, ...(showU && uT > 0 ? [{ name: "알수없음", value: uT, c: "var(--unknown)" }] : [])];
  const maxBar = Math.max(...ageChart.map(r => Math.max(r.M, r.F)), 1);
  const barData = ageChart.map(r => ({ name: AGE_LABEL[r.a] || r.a, 남성: r.M, 여성: r.F }));
  const topAge = ageChart.reduce((a, b) => (a.M + a.F + a.U) > (b.M + b.F + b.U) ? a : b, { M: 0, F: 0, U: 0, a: "-" });
  const responseMs = meta?.response_ms;

  const filterParts: string[] = [];
  if (sexes.length) filterParts.push(sexes.map(s => s === "M" ? "남성" : s === "F" ? "여성" : "알수없음").join(", "));
  if (ages.length) filterParts.push(ages.map(a => AGE_LABEL[a] || a).join(", "));
  if (sidos.length) filterParts.push(sidos.length <= 3 ? sidos.map(s => s.replace(/특별시|광역시|특별자치시|특별자치도|도/g, "")).join(", ") : `${sidos.length}개 시도`);
  if (sigoongus.length) filterParts.push(sigoongus.length <= 3 ? sigoongus.join(", ") : `${sigoongus.length}개 시군구`);
  if (eupmds.length) filterParts.push(eupmds.length <= 3 ? eupmds.join(", ") : `${eupmds.length}개 읍면동`);
  if (subCats.length) filterParts.push(subCats.join(", "));
  else if (middleCats.length) filterParts.push(middleCats.join(", "));
  else if (majorCats.length) filterParts.push(majorCats.join(", "));
  if (shopCats.length) filterParts.push("🛒 " + shopCats.join(", "));
  const AMOUNT_LABELS: Record<string,string> = { under_5k: "~5천", "5k_10k": "5천~1만", "10k_30k": "1~3만", "30k_50k": "3~5만", "50k_100k": "5~10만", "100k_300k": "10~30만", over_300k: "30만~" };
  if (amountFilters.length) filterParts.push("💰 " + amountFilters.map(a => AMOUNT_LABELS[a] || a).join(", "));
  const CARD_LABELS: Record<string,string> = { KB: "KB국민", NH: "NH농협", BC: "BC", SH: "신한", LOCA: "LOCA", NHPAY: "NH페이", OCB: "OCB", SKT: "SKT", SYRUP: "시럽", DLOCA: "D-LOCA" };
  if (cardCompanies.length) filterParts.push("🏦 " + cardCompanies.map(c => CARD_LABELS[c] || c).join(", "));
  const TELE_LABELS: Record<string,string> = { K: "KT", T: "SKT", U: "LG U+", Z: "알뜰폰" };
  if (telecoms.length) filterParts.push("📡 " + telecoms.map(t => TELE_LABELS[t] || t).join(", "));
  if (mobileBrands.length) filterParts.push("📱 " + mobileBrands.map(b => ({Apple:"애플",SAMSUNG:"삼성",LG:"LG",ZTE:"ZTE",XIAOMI:"샤오미"} as Record<string,string>)[b] || b).join(", "));
  if (audCats.length) filterParts.push("🏷️ " + audCats.join(", "));
  if (apprlValueC && tab === "card") { const mLab = apprlMetric === "cnt" ? "승인횟수" : "승인금액"; const pLab = apprlPeriod + "일"; const oLab = apprlOper === "between" ? `${apprlValueC}~${apprlValue2C || apprlValueC}` : `${apprlOper} ${apprlValueC}`; filterParts.push(`💳 ${mLab}(${pLab}) ${oLab}`); }
  if (uploadSession && uploadInfo) filterParts.push(`📤 ADID ${fmt(uploadInfo.matched)}건 매칭`);

  const sidoShort = (s: string) => s.replace(/특별시|광역시|특별자치시|특별자치도/, "").replace(/도$/, "");

  /* ── AI 타겟 도우미 ①현재 조건 효율 분석 (ai-recommend) — 전 화면 공통, 카드 지표는 있을 때만 첨부 ── */
  const runAiRecommend = async () => {
    setAssistTab("analyze");
    setAiLoading(true); setAiResult(null);
    try {
      const body: any = {
        filters: filterParts.join(" · ") || "전체 오디언스",
        segmentPreview: segEstimate ? { estimated: segEstimate.estimated_audience, selectivity: (segEstimate.selectivity * 100).toFixed(1) } : null,
      };
      if (tab === "card") {
        body.categories = industryData.slice(0, 12).map((it: any) => `${(PARTNER_MAP as any)[it.code] || it.code}: ${fmt(it.users)}명`).join("\n");
        body.ageGender = ageChart.map(a => `${AGE_LABEL[a.a]}: 남${fmt(a.M)} 여${fmt(a.F)}`).join("\n");
        body.regions = regionRank.slice(0, 10).map(r => `${r.name}: ${fmt(r.users)}명`).join("\n");
        body.amountBuckets = amountBuckets.map(b => `${b.label}: ${fmt(b.ads_count)}건`).join("\n");
      }
      const res = await fetch("/api/ai-recommend", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (data.success) setAiResult(data.analysis);
      else alert("AI 분석 실패: " + (data.error || ""));
    } catch (e: any) { alert("AI 분석 에러: " + e.message); }
    finally { setAiLoading(false); }
  };

  /* ── AI 타겟 도우미 ②자연어로 타겟 찾기 (campaign-target) ── */
  const runCampaignFind = async () => {
    if (!campaignText.trim() || campaignLoading) return;
    setCampaignLoading(true); setCampaignResult(null);
    try {
      const res = await fetch("/api/campaign-target", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: campaignText }) });
      const data = await res.json();
      if (data.success) setCampaignResult(data);
      else alert("분석 실패: " + (data.error || ""));
    } catch (e: any) { alert("에러: " + e.message); }
    finally { setCampaignLoading(false); }
  };
  const openAssist = (t: "analyze" | "find") => { setAssistTab(t); setAssistOpen(true); };
  const hasAssistResult = !!aiResult || !!campaignResult;

  return (
    <div style={{ fontFamily: "'Pretendard', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", background: P.bg, minHeight: "100vh", color: P.text, display: "flex" }}>

      {/* ─── LEFT SIDEBAR (geocare AppSidebar 패턴 이식) ─── */}
      <DmpSidebar
        tab={tab as TabId}
        onSelect={(id) => { if (id !== "card") { setMajorCats([]); setMiddleCats([]); setSubCats([]); } setTab(id); }}
        user={user}
        onLogout={onLogout}
        collapsed={sbCollapsed}
      />

      {/* ─── MAIN COLUMN ─── */}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: "100vh" }}>

      {/* TOP BAR — 브레드크럼(DMP Explorer > 고객 > 아이콘+메뉴명+드롭다운) · 하단 그림자 (geocare §11.3) */}
      <header className="dmp-frost" style={{ position: "sticky", top: 0, zIndex: 50, height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 24px", borderBottom: `1px solid ${P.border}`, boxShadow: P.shadowMd }}>
        {/* 사이드바 접기/펼치기 (geocare식 상단바 좌측 트리거) + 브레드크럼 */}
        <nav style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: P.sub, minWidth: 0 }}>
          <button
            onClick={toggleSidebar}
            title={sbCollapsed ? "사이드바 펼치기" : "사이드바 접기"}
            aria-label={sbCollapsed ? "사이드바 펼치기" : "사이드바 접기"}
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              width: 30, height: 30, borderRadius: 8, marginRight: 6, cursor: "pointer",
              background: "transparent", border: `1px solid ${P.border}`, color: P.sub, flexShrink: 0,
            }}
            onMouseEnter={e => { e.currentTarget.style.background = P.bgElevated; e.currentTarget.style.color = P.accent; }}
            onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = P.sub; }}
          >
            {sbCollapsed ? <PanelLeftOpen size={16} strokeWidth={2} /> : <PanelLeftClose size={16} strokeWidth={2} />}
          </button>
          <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>DMP Explorer</span>
          <ChevronRight size={13} strokeWidth={2} style={{ opacity: .45, flexShrink: 0 }} />
          <span style={{ whiteSpace: "nowrap" }}>{SYSTEM_NAME}</span>
          <ChevronRight size={13} strokeWidth={2} style={{ opacity: .45, flexShrink: 0 }} />
          {/* 메뉴 그룹(카테고리) — 번호 접두 제거 */}
          <span style={{ whiteSpace: "nowrap" }}>{(GROUP_LABEL[TABS.find(t => t.id === tab)?.group ?? "explore"] || "").replace(/^\d+\s*·\s*/, "")}</span>
          <ChevronRight size={13} strokeWidth={2} style={{ opacity: .45, flexShrink: 0 }} />
          {/* 현재 메뉴 + 드롭다운(바로 이동) */}
          <div data-bc-menu style={{ position: "relative" }}>
            {(() => { const Cur = TABS.find(t => t.id === tab)?.icon; return (
              <button onClick={() => setBcOpen(o => !o)} style={{
                display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 8px 4px 6px", borderRadius: 8,
                background: bcOpen ? P.bgElevated : "transparent", border: `1px solid ${bcOpen ? P.border : "transparent"}`,
                cursor: "pointer", color: P.text, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap",
              }}>
                {Cur && <Cur size={15} strokeWidth={2.2} style={{ color: P.accent }} />}
                {TAB_LABEL[tab as TabId]}
                <ChevronDown size={13} strokeWidth={2.4} style={{ opacity: .6, transform: bcOpen ? "rotate(180deg)" : "none", transition: "transform .14s" }} />
              </button>
            ); })()}
            {bcOpen && (
              <div className="dmp-pop" style={{
                position: "absolute", top: "100%", left: 0, marginTop: 6, zIndex: 200,
                minWidth: 190, padding: 5, background: P.card, border: `1px solid ${P.border}`,
                borderRadius: 10, boxShadow: P.shadowLg, maxHeight: 420, overflowY: "auto",
              }}>
                {TABS.filter(t => t.roles.includes(user.role)).map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button key={id} onClick={() => { if (id !== "card") { setMajorCats([]); setMiddleCats([]); setSubCats([]); } setTab(id); setBcOpen(false); }} style={{
                      display: "flex", alignItems: "center", gap: 9, width: "100%", padding: "8px 10px", borderRadius: 7,
                      border: "none", cursor: "pointer", textAlign: "left", fontSize: 12.5, fontWeight: active ? 700 : 500,
                      background: active ? P.glow : "transparent", color: active ? P.accent : P.text,
                    }}
                      onMouseEnter={e => { if (!active) e.currentTarget.style.background = P.bgElevated; }}
                      onMouseLeave={e => { if (!active) e.currentTarget.style.background = "transparent"; }}
                    >
                      <Icon size={15} strokeWidth={active ? 2.3 : 1.9} style={{ color: active ? P.accent : P.sub }} />
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {isLoading && <span style={{ fontSize: 10, color: P.f, fontWeight: 600 }}>Loading...</span>}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: P.sub, padding: "4px 10px", borderRadius: 999, background: P.bgElevated, border: `1px solid ${P.borderSoft}` }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: isLive ? P.green : error ? "var(--danger)" : P.sub, boxShadow: isLive ? `0 0 8px ${P.green}` : "none" }} />
            {isLive ? `LIVE · ${responseMs ?? "?"}ms` : error ? "Fallback" : "..."}
          </span>
          <CartButton userId={user.id} onClick={() => setCartOpen(true)} />
          <ThemeMenu />
        </div>
      </header>

      {/* ─── 타겟 정의(페르소나) + 공통 데모그래픽 필터 · 브레드크럼 하단 도킹 고정 ───
           오디언스 탐색 4화면(card/subway/bus/membership)에서만 노출 — 그 외 화면은
           타겟 정의가 무관하므로 숨김(과거 dimmed 표기 → 혼란 제거). */}
      {exploreTab && (
      <div style={{ position: "sticky", top: 56, zIndex: 45, background: P.chrome, borderBottom: `1px solid ${P.border}`, boxShadow: P.shadowSoft }}>
        {/* 타겟 정의(페르소나) — 데이터종류별 + 데모그래픽 결합 정의 (전 화면 고정) */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 28px", borderBottom: `1px dashed ${P.border}`, flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 800, color: P.accent, whiteSpace: "nowrap" }} title="데모그래픽·페르소나로 정의한 1차 타겟 모수 — 전 화면 공통 유지">
            <Target size={14} strokeWidth={2.2} /> 1차 타겟 모수
          </span>
          {/* 저장된 페르소나 칩 — 다중 선택 = 필터 합집합 적용 */}
          {personas.map(p => {
            const active = personaIds.includes(p.id);
            return (
              <span key={p.id} title={`${p.filterSummary}${p.estimated ? ` · ≈${fmt(p.estimated)}명` : ""} · 만든이: ${p.userName || "?"}${p.lifestyle ? `\n${p.lifestyle}` : ""}`}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 6px 3px 10px", borderRadius: 999,
                  fontSize: 11, fontWeight: active ? 700 : 500, cursor: "pointer", userSelect: "none",
                  background: active ? `var(--badge-${p.color}-bg)` : "transparent",
                  color: active ? `var(--badge-${p.color}-fg)` : P.sub,
                  border: `1px solid ${active ? `var(--badge-${p.color}-bg)` : P.border}`,
                  transition: "all .13s",
                }}
                onClick={() => togglePersona(p.id)}
              >
                {p.name}
                <span onClick={e => { e.stopPropagation(); addPersonaToCart(p); }} title="카트에 담기"
                  style={{ display: "inline-flex", width: 15, height: 15, alignItems: "center", justifyContent: "center", borderRadius: "50%", opacity: .6 }}>
                  <ShoppingCart size={10} strokeWidth={2.4} />
                </span>
                <span onClick={e => { e.stopPropagation(); removePersona(p.id); }} title="페르소나 삭제"
                  style={{ display: "inline-flex", width: 15, height: 15, alignItems: "center", justifyContent: "center", borderRadius: "50%", fontSize: 11, lineHeight: 1, opacity: .55 }}>×</span>
              </span>
            );
          })}
          <button onClick={() => setTab("persona")} style={{
            display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 11px", borderRadius: 999,
            fontSize: 11, fontWeight: 600, cursor: "pointer", background: "transparent",
            border: `1px dashed ${P.accent}`, color: P.accent,
          }}>
            <Sparkles size={12} strokeWidth={2.2} /> 페르소나 빌더
          </button>
          <span style={{ fontSize: 12, color: filterParts.length ? P.text : P.sub, fontWeight: filterParts.length ? 600 : 400, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {filterParts.length ? filterParts.join(" · ") : "전체 오디언스 (필터 미설정)"}
          </span>

          {/* ── 우측: 모수 다단계 도출 + AI 제안(아티팩트) ── */}
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
            {segEstimate && (
              <span title="전체 DMP 모수 → 필터 선택도 → 추정 오디언스" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 11, color: P.sub, whiteSpace: "nowrap", opacity: segValidating ? 0.5 : 1, transition: "opacity .2s" }}>
                <span>전체 <b style={{ color: P.text, fontWeight: 700 }}>{fmt(segEstimate.total_audience)}</b></span>
                <ChevronRight size={11} strokeWidth={2.4} style={{ color: P.sub2 }} />
                <span>선택 <b style={{ color: P.text, fontWeight: 700 }}>{(segEstimate.selectivity * 100).toFixed(1)}%</b></span>
                <ChevronRight size={11} strokeWidth={2.4} style={{ color: P.sub2 }} />
                <span style={{ fontSize: 13, fontWeight: 900, color: P.accent, letterSpacing: "-0.02em" }}>≈{fmt(segEstimate.estimated_audience)}<span style={{ fontSize: 10, fontWeight: 500, color: P.sub }}>명</span></span>
              </span>
            )}
            {/* AI 타겟 도우미 — 자연어 찾기 + 현재 조건 분석 통합 */}
            <button onClick={() => openAssist("analyze")} title="AI 타겟 도우미 — 현재 조건 효율 분석 + 자연어로 타겟 찾기" style={{ position: "relative", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 600, color: "var(--badge-violet-fg)", background: "var(--badge-violet-bg)", border: "1px solid color-mix(in srgb, var(--badge-violet-fg) 22%, transparent)", borderRadius: 999, padding: "5px 13px", cursor: aiLoading || campaignLoading ? "wait" : "pointer", opacity: (aiLoading || campaignLoading) ? 0.7 : 1 }}>
              {(aiLoading || campaignLoading) ? <RefreshCw size={13} strokeWidth={2.2} className="dmp-spin" /> : <Bot size={13} strokeWidth={2.2} />}
              AI 타겟 도우미
              {hasAssistResult && <span title="생성된 제안 있음" style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--badge-violet-fg)" }} />}
            </button>
          </div>
        </div>
        {/* 공통 데모그래픽 (성별·연령·지역) — 소비 화면에서만 활성 */}
        <div style={{ padding: "8px 28px", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", opacity: demoActive ? 1 : 0.45, pointerEvents: demoActive ? "auto" : "none", filter: demoActive ? "none" : "grayscale(0.6)" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 10, fontWeight: 700, color: P.sub2, letterSpacing: ".04em", whiteSpace: "nowrap" }}>
            <Users size={12} strokeWidth={2} /> 공통 필터
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>성별</span>
            {SEX_OPTIONS.map(o => <ToggleChip key={o.id} label={o.label} active={sexes.includes(o.id)} onClick={() => setSexes(sexes.includes(o.id) ? sexes.filter(x => x !== o.id) : [...sexes, o.id])} />)}
          </div>
          <span style={{ width: 1, height: 22, background: P.border }} />
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>연령</span>
            {AGE_ORDER.map(a => <ToggleChip key={a} label={AGE_LABEL[a]} active={ages.includes(a)} onClick={() => setAges(ages.includes(a) ? ages.filter(x => x !== a) : [...ages, a])} />)}
          </div>
          <span style={{ width: 1, height: 22, background: P.border }} />
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>지역</span>
            {sidos.map(s => <Tag key={s} label={sidoShort(s)} onRemove={() => { setSidos(sidos.filter(x => x !== s)); setSigoongus([]); setEupmds([]); }} />)}
            <DropdownMulti options={SIDO_LIST.map(s => ({ value: s, label: s }))} selected={sidos} onChange={v => { setSidos(v); if (v.length !== 1) { setSigoongus([]); setEupmds([]); } }} placeholder="시도 추가" />
            {sidos.length === 1 && (<>
              <span style={{ color: P.sub, fontSize: 11, margin: "0 2px" }}>›</span>
              {sigoongus.map(g => <Tag key={`gg-${g}`} label={`↳ ${g}`} onRemove={() => { setSigoongus(sigoongus.filter(x => x !== g)); setEupmds([]); }} />)}
              <DropdownMulti options={sigoongOptions.map(o => ({ value: o.sigoongu_nm, label: `${o.sigoongu_nm}` }))} selected={sigoongus} onChange={v => { setSigoongus(v); if (v.length !== 1) setEupmds([]); }} placeholder={sigoongOptions.length ? "+ 시군구" : "시군구 로딩…"} />
            </>)}
            {sidos.length === 1 && sigoongus.length === 1 && (<>
              <span style={{ color: P.sub, fontSize: 11, margin: "0 2px" }}>›</span>
              {eupmds.map(e => <Tag key={`em-${e}`} label={`↳ ${e}`} onRemove={() => setEupmds(eupmds.filter(x => x !== e))} />)}
              <DropdownMulti options={eupmdOptions.map(o => ({ value: o.eupmeuandong_nm, label: `${o.eupmeuandong_nm}` }))} selected={eupmds} onChange={setEupmds} placeholder={eupmdOptions.length ? "+ 읍면동" : "읍면동 로딩…"} />
            </>)}
          </div>
          {!demoActive && (
            <span style={{ marginLeft: "auto", fontSize: 10, color: P.sub, fontStyle: "italic", whiteSpace: "nowrap" }}>이 화면은 화면 내 자체 필터 사용 — 공통 필터 미적용</span>
          )}
        </div>
      </div>
      )}

      {/* ─── 콘텐츠 헤더 (오디언스 탐색 4화면 통일: 제목 + 설명 + 공통 액션) ─── */}
      {exploreTab && (
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", padding: "16px 28px 4px" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              {(() => { const T = TABS.find(t => t.id === tab); const Icon = T?.icon; return Icon ? <span style={{ display: "inline-flex", width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 9, background: "var(--badge-teal-bg)", color: "var(--badge-teal-fg)" }}><Icon size={17} strokeWidth={2.1} /></span> : null; })()}
              <h2 style={{ fontSize: 17, fontWeight: 800, color: P.text, margin: 0, letterSpacing: "-0.02em" }}>{EXPLORE_META[tab]?.title || TAB_LABEL[tab]}</h2>
            </div>
            <p style={{ fontSize: 12, color: P.sub, margin: "5px 0 0", lineHeight: 1.5 }}>{EXPLORE_META[tab]?.desc}</p>
          </div>
          {/* 공통 액션 — 정의된 타겟에 대한 '담기 → 전송' (정의 보조는 상단 1차 모수 존으로 이관) */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <button onClick={openCartForm} title="현재 1·2차 조건에 이름을 붙여 오디언스 카트에 담습니다 → ‘생성된 오디언스’에서 라벨·태그로 관리" style={{ padding: "7px 15px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, background: P.card, color: P.accent, border: `1px solid ${P.accent}` }}><ShoppingCart size={14} strokeWidth={2.2} /> 오디언스 담기</button>
            <button onClick={() => { setExportOpen(true); setExportResult(null); setExportName(""); setExportMemo(""); }} style={{ padding: "7px 18px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, background: "linear-gradient(135deg, var(--male), var(--accent))", color: "#fff", border: "none", boxShadow: P.shadowSoft }}><Send size={14} strokeWidth={2.2} /> 런컴 타겟 전송</button>
          </div>
        </div>
      )}

      {/* ─── 화면 필터 (카드 전용 · 접기/펼치기 · 2컬럼) ─── */}
      {tab === "card" && (
      <div style={{ borderBottom: `1px solid ${P.border}` }}>
        {/* 좌상단 접기/펼치기 토글 — 기본 펼침 */}
        <button
          onClick={() => setFilterOpen(o => !o)}
          title={filterOpen ? "화면 필터 접기" : "화면 필터 펼치기"}
          style={{
            display: "flex", alignItems: "center", gap: 8, width: "100%",
            padding: "11px 28px", background: filterOpen ? P.bgElevated : "transparent",
            border: "none", borderBottom: filterOpen ? `1px solid ${P.border}` : "none",
            cursor: "pointer", textAlign: "left", color: P.text,
          }}
        >
          <ChevronDown size={16} strokeWidth={2.4} style={{ color: P.accent, transform: filterOpen ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform .16s" }} />
          <Filter size={14} strokeWidth={2} style={{ color: P.accent }} />
          <span style={{ fontSize: 10, fontWeight: 800, color: "var(--badge-teal-fg)", background: "var(--badge-teal-bg)", padding: "2px 7px", borderRadius: 6 }}>2차 필터</span>
          <span style={{ fontSize: 12.5, fontWeight: 700 }}>카드 데이터 상세</span>
          <span style={{ fontSize: 10.5, color: P.sub, fontWeight: 400 }}>1차 모수를 좁히는 카드 전용 조건</span>
          <span style={{ fontSize: 10.5, color: P.sub, fontWeight: 500 }}>· {filterOpen ? "펼침" : "접힘"}</span>
          {filterParts.length > 0 && (
            <span style={{ marginLeft: 4, fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: "var(--badge-teal-bg)", color: "var(--badge-teal-fg)" }}>
              {filterParts.length}개 적용
            </span>
          )}
          {!filterOpen && filterParts.length > 0 && (
            <span style={{ marginLeft: 4, fontSize: 10, color: P.sub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 520 }}>· {filterParts.join(" · ")}</span>
          )}
        </button>

        {filterOpen && (
        <div style={{ padding: "14px 28px", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px 28px", alignItems: "start" }}>
        {/* 업종 — 카드 탭 전용 */}
        {tab === "card" && <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>업종</span>
          {majorCats.map(c => <Tag key={c} label={c} onRemove={() => { setMajorCats(majorCats.filter(x => x !== c)); const mids = categories.find(cat => cat.major === c)?.middles.map(m => m.middle) || []; setMiddleCats(middleCats.filter(x => !mids.includes(x))); setSubCats([]); }} />)}
          {middleCats.map(c => <Tag key={`m-${c}`} label={`↳ ${c}`} onRemove={() => { setMiddleCats(middleCats.filter(x => x !== c)); setSubCats([]); }} />)}
          {subCats.map(c => <Tag key={`s-${c}`} label={`↳ ${c}`} onRemove={() => setSubCats(subCats.filter(x => x !== c))} />)}
          <DropdownMulti options={categories.map(c => ({ value: c.major, label: `${c.major} (${c.codeCount})` }))} selected={majorCats} onChange={v => { setMajorCats(v); setMiddleCats([]); setSubCats([]); }} placeholder="대분류" />
          {majorCats.length > 0 && availableMiddles.length > 0 && (
            <DropdownMulti options={availableMiddles.map(m => ({ value: m.middle, label: `${m.middle} (${m.codeCount})` }))} selected={middleCats} onChange={v => { setMiddleCats(v); if (v.length !== 1) setSubCats([]); }} placeholder="중분류" />
          )}
          {middleCats.length === 1 && (
            <DropdownMulti
              options={subOptions.map(o => ({ value: o.subcategory, label: `${o.subcategory}` }))}
              selected={subCats}
              onChange={setSubCats}
              placeholder={subOptions.length ? "+ 소분류" : "소분류 로딩…"}
            />
          )}
          {middleCats.length > 1 && (
            <span style={{ fontSize: 10, color: P.sub, fontStyle: "italic" }}>※ 소분류는 중분류 1개 선택 시 활성화</span>
          )}
        </div>}

        {/* 쇼핑 카테고리 */}
        {tab === "card" && shopCategories.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>쇼핑</span>
            {shopCats.map(c => <Tag key={`sc-${c}`} label={c} onRemove={() => setShopCats(shopCats.filter(x => x !== c))} />)}
            <DropdownMulti options={shopCategories.map(c => ({ value: c.name, label: `${c.name} (${fmt(c.cnt)})` }))} selected={shopCats} onChange={setShopCats} placeholder="+ 쇼핑 카테고리" />
          </div>
        )}

        {/* 금액구간 */}
        {tab === "card" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>금액</span>
            {amountFilters.map(a => <Tag key={`amt-${a}`} label={({under_5k:"~5천","5k_10k":"5천~1만","10k_30k":"1~3만","30k_50k":"3~5만","50k_100k":"5~10만","100k_300k":"10~30만",over_300k:"30만~"} as Record<string,string>)[a] || a} onRemove={() => setAmountFilters(amountFilters.filter(x => x !== a))} />)}
            <DropdownMulti options={[
              { value: "under_5k", label: "~5천원" },
              { value: "5k_10k", label: "5천~1만원" },
              { value: "10k_30k", label: "1~3만원" },
              { value: "30k_50k", label: "3~5만원" },
              { value: "50k_100k", label: "5~10만원" },
              { value: "100k_300k", label: "10~30만원" },
              { value: "over_300k", label: "30만원~" },
            ]} selected={amountFilters} onChange={setAmountFilters} placeholder="+ 금액구간" />
            {amountBuckets.length > 0 && (() => {
              const HIGH_ORDER = ["over_300k","100k_300k","50k_100k","30k_50k","10k_30k","5k_10k","under_5k"];
              const LOW_ORDER = ["under_5k","5k_10k","10k_30k","30k_50k","50k_100k","100k_300k","over_300k"];
              const bucketMap = Object.fromEntries(amountBuckets.map(b => [b.bucket, b.ads_count]));
              const total = amountBuckets.reduce((s, b) => s + b.ads_count, 0);
              const selectPct = (order: string[], pct: number) => {
                const target = total * pct / 100;
                let cum = 0; const selected: string[] = [];
                for (const k of order) { cum += (bucketMap[k] || 0); selected.push(k); if (cum >= target) break; }
                setAmountFilters(selected);
              };
              return (
                <span style={{ display: "inline-flex", gap: 3, marginLeft: 4, borderLeft: "1px solid var(--border)", paddingLeft: 8 }}>
                  {[10,20,30].map(p => <button key={`hi-${p}`} onClick={() => selectPct(HIGH_ORDER, p)} style={{ fontSize: 9, padding: "2px 8px", borderRadius: 10, border: "1px solid var(--badge-violet-bg)", background: "var(--badge-violet-bg)", color: "var(--badge-violet-fg)", cursor: "pointer", fontWeight: 600 }}>상위{p}%</button>)}
                  {[30,20,10].map(p => <button key={`lo-${p}`} onClick={() => selectPct(LOW_ORDER, p)} style={{ fontSize: 9, padding: "2px 8px", borderRadius: 10, border: "1px solid var(--badge-teal-bg)", background: "var(--badge-teal-bg)", color: "var(--accent)", cursor: "pointer", fontWeight: 600 }}>하위{p}%</button>)}
                </span>
              );
            })()}
          </div>
        )}

        {/* 매체/카드사 */}
        {tab === "card" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>매체</span>
            {cardCompanies.map(c => <Tag key={`cc-${c}`} label={({KB:"KB국민",NH:"NH농협",BC:"BC",SH:"신한",LOCA:"LOCA",NHPAY:"NH페이",OCB:"OCB",SKT:"SKT",SYRUP:"시럽",DLOCA:"D-LOCA"} as Record<string,string>)[c] || c} onRemove={() => setCardCompanies(cardCompanies.filter(x => x !== c))} />)}
            <DropdownMulti options={[
              { value: "KB", label: "KB국민" },
              { value: "NH", label: "NH농협" },
              { value: "NHPAY", label: "NH페이" },
              { value: "BC", label: "BC카드" },
              { value: "SH", label: "신한카드" },
              { value: "LOCA", label: "LOCA" },
              { value: "DLOCA", label: "D-LOCA" },
              { value: "OCB", label: "OCB" },
              { value: "SKT", label: "SKT" },
              { value: "SYRUP", label: "시럽" },
            ]} selected={cardCompanies} onChange={setCardCompanies} placeholder="+ 매체/카드사" />
          </div>
        )}

        {/* 통신사 */}
        {tab === "card" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>통신</span>
            {telecoms.map(t => <Tag key={`tel-${t}`} label={({K:"KT",T:"SKT",U:"LG U+",Z:"알뜰폰"} as Record<string,string>)[t] || t} onRemove={() => setTelecoms(telecoms.filter(x => x !== t))} />)}
            <DropdownMulti options={[
              { value: "K", label: "KT" },
              { value: "T", label: "SKT" },
              { value: "U", label: "LG U+" },
              { value: "Z", label: "알뜰폰" },
            ]} selected={telecoms} onChange={setTelecoms} placeholder="+ 통신사" />
          </div>
        )}

        {/* 모바일 브랜드 */}
        {tab === "card" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>단말</span>
            {mobileBrands.map(b => <Tag key={`mb-${b}`} label={({Apple:"애플",SAMSUNG:"삼성",LG:"LG",ZTE:"ZTE",XIAOMI:"샤오미"} as Record<string,string>)[b] || b} onRemove={() => setMobileBrands(mobileBrands.filter(x => x !== b))} />)}
            <DropdownMulti options={[
              { value: "Apple", label: "애플" },
              { value: "SAMSUNG", label: "삼성" },
              { value: "LG", label: "LG" },
              { value: "ZTE", label: "ZTE" },
              { value: "XIAOMI", label: "샤오미" },
            ]} selected={mobileBrands} onChange={setMobileBrands} placeholder="+ 단말" />
          </div>
        )}

        {/* 대카테고리 */}
        {tab === "card" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>소비</span>
            {audCats.map(c => <Tag key={`ac-${c}`} label={c} onRemove={() => setAudCats(audCats.filter(x => x !== c))} />)}
            <DropdownMulti options={[
              { value: "유통", label: "유통" },
              { value: "식생활", label: "식생활" },
              { value: "의료/미용", label: "의료/미용" },
              { value: "서비스", label: "서비스" },
              { value: "자동차", label: "자동차" },
              { value: "여행", label: "여행" },
              { value: "레포츠/문화/취미", label: "레포츠/문화/취미" },
              { value: "의생활", label: "의생활" },
              { value: "교육", label: "교육" },
              { value: "내구재", label: "내구재" },
              { value: "주거생활", label: "주거생활" },
              { value: "유흥", label: "유흥" },
              { value: "기타", label: "기타" },
            ]} selected={audCats} onChange={setAudCats} placeholder="+ 대카테고리" />
          </div>
        )}

        {/* 결제 (카드 승인 횟수/금액) */}
        {tab === "card" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>결제</span>
            <div style={{ display: "inline-flex", borderRadius: 6, overflow: "hidden", border: "1px solid var(--border)" }}>
              {([["cnt","승인횟수"],["amt","승인금액"]] as const).map(([v, lab]) => (
                <button key={v} onClick={() => setApprlMetric(v)} style={{ padding: "5px 10px", fontSize: 11, fontWeight: 600, border: "none", cursor: "pointer", background: apprlMetric === v ? P.accent : "var(--card)", color: apprlMetric === v ? "var(--card)" : P.sub }}>{lab}</button>
              ))}
            </div>
            <select value={apprlPeriod} onChange={e => setApprlPeriod(e.target.value as any)} style={{ padding: "5px 8px", fontSize: 11, borderRadius: 6, border: "1px solid var(--border)", background: "var(--card)", color: P.text, cursor: "pointer" }}>
              <option value="30">최근 30일</option>
              <option value="90">최근 90일</option>
              <option value="180">최근 180일</option>
              <option value="365">최근 365일</option>
            </select>
            <select value={apprlOper} onChange={e => setApprlOper(e.target.value as any)} style={{ padding: "5px 8px", fontSize: 11, borderRadius: 6, border: "1px solid var(--border)", background: "var(--card)", color: P.text, cursor: "pointer" }}>
              <option value=">=">이상</option>
              <option value="<=">이하</option>
              <option value="between">범위</option>
            </select>
            <input type="number" value={apprlValue} onChange={e => setApprlValue(e.target.value)} onBlur={commitApprl} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} placeholder={apprlMetric === "cnt" ? "횟수" : "금액(원)"} style={{ width: 90, padding: "5px 8px", fontSize: 11, borderRadius: 6, border: "1px solid var(--border)", background: "var(--card)", color: P.text }} />
            {apprlOper === "between" && (
              <>
                <span style={{ fontSize: 11, color: P.sub }}>~</span>
                <input type="number" value={apprlValue2} onChange={e => setApprlValue2(e.target.value)} onBlur={commitApprl} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} placeholder={apprlMetric === "cnt" ? "횟수" : "금액(원)"} style={{ width: 90, padding: "5px 8px", fontSize: 11, borderRadius: 6, border: "1px solid var(--border)", background: "var(--card)", color: P.text }} />
              </>
            )}
            {(apprlValue || apprlValueC) && (
              <button onClick={() => { setApprlValue(""); setApprlValue2(""); setApprlValueC(""); setApprlValue2C(""); }} style={{ padding: "4px 8px", fontSize: 11, borderRadius: 6, border: "1px solid var(--border)", background: "var(--card)", color: P.sub, cursor: "pointer" }}>초기화</button>
            )}
          </div>
        )}

        {/* ADID 업로드 */}
        {tab === "card" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>ADID</span>
            {uploadSession && uploadInfo ? (
              <>
                <span style={{ padding: "4px 10px", borderRadius: 16, fontSize: 10, fontWeight: 600, background: "var(--badge-info-bg)", color: "var(--badge-info-fg)", border: "1px solid var(--badge-info-bg)" }}>
                  {fmt(uploadInfo.matched)}건 매칭 / {fmt(uploadInfo.total)}건 업로드 ({uploadInfo.rate}%)
                </span>
                <button onClick={() => { setUploadSession(null); setUploadInfo(null); }} style={{ fontSize: 10, color: P.sub, background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}>해제</button>
              </>
            ) : (
              <label style={{ fontSize: 11, color: P.accent, cursor: "pointer", padding: "4px 12px", borderRadius: 16, border: `1px dashed color-mix(in srgb, var(--accent) 40%, transparent)`, background: `color-mix(in srgb, var(--accent) 3%, transparent)` }}>
                {uploading ? "업로드 중..." : "+ ADID 파일 업로드"}
                <input type="file" accept=".csv,.txt,.tsv" style={{ display: "none" }} disabled={uploading} onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  // 워커(Railway) 직접 업로드: Vercel 본문 한계(4.5MB)를 거치지 않는다.
                  // 대조 대상 = BigQuery 전체 모집단(feature_adid ∪ bsa_audience) — 화면 미러(약 1/9) 아님.
                  const MB = 1024 * 1024;
                  const MAX_MB = 200;
                  if (file.size > MAX_MB * MB) {
                    alert(`파일이 너무 큽니다 (${(file.size / MB).toFixed(1)}MB).\n한 번에 ${MAX_MB}MB까지 업로드할 수 있습니다. 파일을 나누어 업로드해 주세요.`);
                    e.target.value = "";
                    return;
                  }
                  setUploading(true);
                  try {
                    const tRes = await fetch("/api/adid-upload-token", { method: "POST" });
                    const tData = await tRes.json().catch(() => null);
                    if (!tRes.ok || !tData?.success) {
                      alert(tRes.status === 401 ? "로그인이 만료되었습니다. 다시 로그인해 주세요." : `업로드 준비 실패: ${tData?.error || `HTTP ${tRes.status}`}`);
                      return;
                    }
                    const res = await fetch(tData.upload_url, {
                      method: "POST",
                      headers: { Authorization: `Bearer ${tData.token}`, "Content-Type": "application/octet-stream" },
                      body: file,
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok || !data) {
                      const detail = data?.detail || `HTTP ${res.status}`;
                      alert(
                        detail === "upload_token_expired"
                          ? "업로드 준비 시간(5분)이 지났습니다. 다시 시도해 주세요."
                          : `업로드 실패: ${detail}`
                      );
                      return;
                    }
                    if (!data.total_uploaded) {
                      alert("파일에서 올바른 ADID를 찾지 못했습니다.");
                      return;
                    }
                    setUploadSession(data.session_id || tData.session_id);
                    setUploadInfo({ total: data.total_uploaded, matched: data.matched, rate: data.match_rate });
                  } catch (err: any) {
                    alert("업로드 에러: " + err.message);
                  } finally {
                    setUploading(false);
                    e.target.value = "";
                  }
                }} />
              </label>
            )}
          </div>
        )}

        {/* 조회기간 */}
        {(tab === "card" || tab === "spending" || tab === "cards") && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10, color: P.sub, fontWeight: 700, letterSpacing: ".06em", width: 32 }}>기간</span>
            {[{ m: 12, label: "1년" }, { m: 1, label: "1개월" }, { m: 3, label: "3개월" }, { m: 6, label: "6개월" }].map(o => (
              <ToggleChip key={o.m} label={o.label} active={!useYmCustom && ymPreset === o.m} onClick={() => { setYmPreset(o.m); setUseYmCustom(false); }} />
            ))}
            <ToggleChip label="직접선택" active={useYmCustom} onClick={() => setUseYmCustom(true)} />
            {useYmCustom && (
              <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 4 }}>
                <input type="month" value={ymCustomFrom} onChange={e => setYmCustomFrom(e.target.value)}
                  min="2025-09" max="2026-03"
                  style={{ fontSize: 11, padding: "4px 8px", borderRadius: 6, border: `1px solid ${P.border}`, color: P.text, background: P.card, outline: "none", cursor: "pointer" }} />
                <span style={{ fontSize: 10, color: P.sub }}>~</span>
                <input type="month" value={ymCustomTo} onChange={e => setYmCustomTo(e.target.value)}
                  min={ymCustomFrom || "2025-09"} max="2026-03"
                  style={{ fontSize: 11, padding: "4px 8px", borderRadius: 6, border: `1px solid ${P.border}`, color: P.text, background: P.card, outline: "none", cursor: "pointer" }} />
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {anyFilter && <button onClick={reset} style={{ fontSize: 10, color: P.accent, background: "none", border: `1px solid color-mix(in srgb, var(--accent) 27%, transparent)`, borderRadius: 16, padding: "4px 14px", cursor: "pointer", fontWeight: 600 }}>✕ 초기화</button>}
            {filterParts.length > 0 && <span style={{ fontSize: 10, color: P.sub }}>{filterParts.join(" · ")}</span>}
          </div>
          {/* 액션 버튼은 상단 콘텐츠 헤더로 통일 이관됨 (4화면 공통) — 정의/담기/전송 3존 */}
        </div>
        </div>
        )}
      </div>
      )}

      {/* 인라인 'AI 오디언스 탐색'은 사이드바 '퀵 AI 오디언스' 메뉴로 일원화(중복 제거) */}

      {/* ─── AI 타겟 도우미 (통합 모달) — ①현재 조건 효율 분석 ②자연어로 타겟 찾기 ─── */}
      {assistOpen && (
        <div onClick={() => setAssistOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 120, background: "var(--scrim)", backdropFilter: "blur(2px)", WebkitBackdropFilter: "blur(2px)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "6vh 20px 40px", overflowY: "auto" }}>
          <div onClick={e => e.stopPropagation()} style={{ width: "min(920px, 100%)", background: P.card, borderRadius: 16, border: `1px solid ${P.border}`, boxShadow: P.shadowLg, overflow: "hidden" }}>
            {/* 헤더 */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 22px", borderBottom: `1px solid ${P.border}`, background: "linear-gradient(135deg, var(--badge-violet-bg), transparent)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ display: "inline-flex", width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 9, background: "var(--badge-violet-bg)", color: "var(--badge-violet-fg)" }}><Bot size={18} strokeWidth={2.2} /></span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: P.text }}>AI 타겟 도우미</div>
                  <div style={{ fontSize: 11, color: P.sub, marginTop: 1, maxWidth: 640, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{filterParts.join(" · ") || "전체 오디언스"}{segEstimate ? ` · ≈${fmt(segEstimate.estimated_audience)}명` : ""}</div>
                </div>
              </div>
              <button onClick={() => setAssistOpen(false)} title="닫기" style={{ display: "inline-flex", width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 8, background: "transparent", border: `1px solid ${P.border}`, color: P.sub, cursor: "pointer" }}><XCircle size={16} strokeWidth={2} /></button>
            </div>
            {/* 탭 스위처 */}
            <div style={{ display: "flex", gap: 6, padding: "12px 22px 0" }}>
              {([["analyze", "현재 조건 효율 분석"], ["find", "자연어로 타겟 찾기"]] as [typeof assistTab, string][]).map(([id, label]) => (
                <button key={id} onClick={() => setAssistTab(id)} style={{ padding: "7px 15px", borderRadius: "9px 9px 0 0", fontSize: 12.5, fontWeight: assistTab === id ? 800 : 500, cursor: "pointer", border: "none", borderBottom: `2px solid ${assistTab === id ? P.accent : "transparent"}`, background: "transparent", color: assistTab === id ? P.text : P.sub }}>{label}</button>
              ))}
            </div>
            <div style={{ borderTop: `1px solid ${P.border}`, padding: 22, maxHeight: "68vh", overflowY: "auto" }}>
              {/* ① 현재 조건 효율 분석 */}
              {assistTab === "analyze" && (
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
                    <div style={{ fontSize: 12, color: P.sub, lineHeight: 1.5 }}>현재 1·2차 타겟 조건을 데이터로 분석해 효율 인사이트와 추천 조합을 제안합니다.</div>
                    <button onClick={runAiRecommend} disabled={aiLoading} style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "#fff", background: "linear-gradient(135deg, var(--male), var(--accent))", border: "none", borderRadius: 8, padding: "8px 16px", cursor: aiLoading ? "wait" : "pointer", opacity: aiLoading ? 0.6 : 1 }}>
                      {aiLoading ? <RefreshCw size={13} strokeWidth={2.4} className="dmp-spin" /> : <Bot size={13} strokeWidth={2.2} />}{aiResult ? "다시 분석" : "분석 실행"}
                    </button>
                  </div>
                  {!aiResult && !aiLoading && <div style={{ padding: "36px 0", textAlign: "center", fontSize: 12.5, color: P.sub2 }}>‘분석 실행’을 누르면 현재 조건에 대한 AI 제안이 생성됩니다.</div>}
                  {aiResult && (<>
                    {aiResult.summary && <div style={{ fontSize: 13, color: "var(--text)", lineHeight: 1.65, marginBottom: 16, padding: "12px 16px", background: P.cardAlt, borderRadius: 10 }}>{aiResult.summary}</div>}
                    {aiResult.insights?.length > 0 && (
                      <div style={{ marginBottom: 18 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: P.text, marginBottom: 8 }}><Lightbulb size={14} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: P.accent }} />핵심 인사이트</div>
                        {aiResult.insights.map((ins: string, i: number) => (
                          <div key={i} style={{ fontSize: 12.5, color: "var(--sub)", padding: "5px 0 5px 12px", borderLeft: "2px solid var(--accent)", marginBottom: 5 }}>{ins}</div>
                        ))}
                      </div>
                    )}
                    {aiResult.recommendations?.length > 0 && (
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: P.text, marginBottom: 10 }}><Target size={14} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: P.accent }} />추천 타겟 조합</div>
                        <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(240px, 1fr))`, gap: 12 }}>
                          {aiResult.recommendations.map((rec: any, i: number) => (
                            <div key={i} style={{ background: P.cardAlt, borderRadius: 12, padding: 16, border: `1px solid ${P.border}` }}>
                              <div style={{ fontSize: 13, fontWeight: 800, color: P.text, marginBottom: 7 }}>{"ⓐⓑⓒⓓ"[i] || "●"} {rec.label}</div>
                              {rec.description && <div style={{ fontSize: 11.5, color: "var(--sub)", marginBottom: 8, lineHeight: 1.5 }}>{rec.description}</div>}
                              <div style={{ fontSize: 11.5, color: "var(--text)", padding: "7px 10px", background: "var(--badge-violet-bg)", borderRadius: 8, marginBottom: 7 }}>
                                <span style={{ fontWeight: 700 }}>조건:</span> {rec.filters}
                              </div>
                              {rec.estimated_audience && <div style={{ fontSize: 11.5, color: P.accent, fontWeight: 700 }}>추정 규모: {rec.estimated_audience}</div>}
                              {rec.reason && <div style={{ fontSize: 10.5, color: "var(--sub-2)", marginTop: 5, lineHeight: 1.5 }}>{rec.reason}</div>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>)}
                </div>
              )}
              {/* ② 자연어로 타겟 찾기 */}
              {assistTab === "find" && (
                <div>
                  <div style={{ fontSize: 12, color: P.sub, lineHeight: 1.5, marginBottom: 12 }}>캠페인을 자연어로 기술하면 AI가 타겟 조건 후보를 추천합니다. (타겟 정의 보조)</div>
                  <div style={{ display: "flex", gap: 8, marginBottom: campaignResult ? 16 : 0 }}>
                    <input value={campaignText} onChange={e => setCampaignText(e.target.value)} placeholder="예: 수입차를 많이 살 것 같은 고소득 고객, 20대 여성 뷰티 관심 타겟, 건강식품 구매 가능성 높은 중장년..." style={{ flex: 1, padding: "10px 14px", borderRadius: 8, border: `1px solid ${P.border}`, fontSize: 13, outline: "none", background: P.bg, color: P.text }} onKeyDown={e => { if (e.key === "Enter" && campaignText.trim() && !campaignLoading) { e.preventDefault(); runCampaignFind(); } }} />
                    <button disabled={!campaignText.trim() || campaignLoading} onClick={runCampaignFind} style={{ padding: "10px 20px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: campaignLoading ? "wait" : "pointer", background: P.app, color: "#fff", border: "none", opacity: (!campaignText.trim() || campaignLoading) ? .5 : 1, whiteSpace: "nowrap" }}>
                      {campaignLoading ? "분석 중..." : "타겟 추천"}
                    </button>
                  </div>
                  {campaignResult && (
                    <div>
                      {campaignResult.analysis && <div style={{ fontSize: 13, color: "var(--text)", lineHeight: 1.6, padding: "10px 14px", background: P.cardAlt, borderRadius: 8, marginBottom: 12 }}>{campaignResult.analysis}</div>}
                      <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(220px, 1fr))`, gap: 10 }}>
                        {(campaignResult.recommendations || []).map((rec: any, i: number) => (
                          <div key={i} style={{ background: P.cardAlt, borderRadius: 10, padding: 14, border: `1px solid ${P.border}`, display: "flex", flexDirection: "column" }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: P.app, marginBottom: 6 }}>{"ⓐⓑⓒⓓ"[i]} {rec.label}</div>
                            <div style={{ fontSize: 11, color: "var(--sub)", marginBottom: 8 }}>{rec.description}</div>
                            <div style={{ fontSize: 11, color: "var(--text)", padding: "6px 10px", background: "var(--badge-violet-bg)", borderRadius: 6, marginBottom: 8 }}>
                              <span style={{ fontWeight: 600 }}>조건:</span> {rec.filter_summary}
                            </div>
                            <div style={{ fontSize: 18, fontWeight: 900, color: rec.estimated_audience > 0 ? P.app : "var(--sub-2)" }}>
                              {rec.estimated_audience > 0 ? fmt(rec.estimated_audience) : "—"}<span style={{ fontSize: 11, fontWeight: 500, color: P.sub, marginLeft: 4 }}>명</span>
                            </div>
                            <div style={{ fontSize: 9, color: "var(--sub-2)", marginTop: 2, marginBottom: 10 }}>실시간 세그먼트 프리뷰 기반</div>
                            <button onClick={() => { if (rec.segments) { applyRecFilters(segmentsToFilters(rec.segments)); setAssistOpen(false); setTab("card"); toastCart(`"${rec.label}" 조건을 화면에 적용했습니다`); } }}
                              disabled={!rec.segments}
                              style={{ marginTop: "auto", padding: "7px 0", borderRadius: 8, fontSize: 11.5, fontWeight: 700, cursor: rec.segments ? "pointer" : "not-allowed", border: "none", background: rec.segments ? P.app : P.border, color: "#fff", opacity: rec.segments ? 1 : 0.6, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                              <MousePointerClick size={12} strokeWidth={2.4} />이 조건으로 탐색
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── 오디언스 담기 미니폼 (이름 지정 후 카트 담기) ─── */}
      {cartFormOpen && (
        <div onClick={() => setCartFormOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 125, background: "var(--scrim)", backdropFilter: "blur(2px)", WebkitBackdropFilter: "blur(2px)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "16vh 20px 40px" }}>
          <div onClick={e => e.stopPropagation()} style={{ width: "min(460px, 100%)", background: P.card, borderRadius: 14, border: `1px solid ${P.border}`, boxShadow: P.shadowLg, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", borderBottom: `1px solid ${P.border}` }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: P.text }}><ShoppingCart size={15} strokeWidth={2.2} style={{ verticalAlign: "-2px", marginRight: 6, color: P.accent }} />오디언스 카트에 담기</div>
              <button onClick={() => setCartFormOpen(false)} style={{ display: "inline-flex", width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 8, background: "transparent", border: `1px solid ${P.border}`, color: P.sub, cursor: "pointer" }}><XCircle size={15} strokeWidth={2} /></button>
            </div>
            <div style={{ padding: "16px 18px" }}>
              <label style={{ fontSize: 10.5, fontWeight: 700, color: P.sub, display: "block", marginBottom: 5 }}>오디언스 이름</label>
              <input autoFocus value={cartName} onChange={e => setCartName(e.target.value.slice(0, 80))}
                onKeyDown={e => { if (e.key === "Enter" && cartName.trim()) confirmAddToCart(); }}
                placeholder="예: 강남 3040 프리미엄 카드소비"
                style={{ width: "100%", padding: "9px 12px", fontSize: 13, borderRadius: 9, border: `1px solid ${P.border}`, background: P.bg, color: P.text, outline: "none", boxSizing: "border-box" }} />
              <div style={{ fontSize: 10.5, color: P.sub, marginTop: 8, lineHeight: 1.5, padding: "8px 11px", background: P.cardAlt, borderRadius: 8 }}>
                <span style={{ fontWeight: 700, color: P.text }}>담기는 조건</span> · {filterParts.join(" · ") || "전체 오디언스"}{segEstimate ? ` · ≈${fmt(segEstimate.estimated_audience)}명` : ""}
                {(tab === "subway" || tab === "bus" || tab === "membership") && (
                  <div style={{ marginTop: 4, color: "var(--badge-warning-fg)" }}>
                    ⚠ 이 화면의 {tab === "membership" ? "가맹점·적립앱·요일·금액구간" : "역·노선"} 등 세부 조건은 <b>탐색 전용</b>입니다 — 담기·송출은 성별·연령·지역 기준으로만 반영됩니다.
                  </div>
                )}
                <div style={{ marginTop: 4, color: P.sub2 }}>분류 라벨·태그·메모는 <b>생성된 오디언스</b> 화면에서 저장 시 지정합니다.</div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                <button onClick={confirmAddToCart} disabled={!cartName.trim()} style={{ flex: 1, padding: "9px 0", borderRadius: 9, fontSize: 12.5, fontWeight: 700, cursor: cartName.trim() ? "pointer" : "not-allowed", background: P.accent, color: "#fff", border: "none", opacity: cartName.trim() ? 1 : 0.5, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}><ShoppingCart size={13} strokeWidth={2.4} />카트에 담기</button>
                <button onClick={() => setCartFormOpen(false)} style={{ padding: "9px 18px", borderRadius: 9, fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: P.bg, color: P.sub, border: `1px solid ${P.border}` }}>취소</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── AUDIENCE TAB ─── */}
      {tab === "card" && (<>
        <div style={{ padding: "16px 28px 4px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
          <Stat label="카드 이용자" value={fmt(total)} sub={anyFilter ? "카드 결제 데이터 · 2차 필터 반영" : "카드 결제 데이터 · 전체"} />
          <Stat label="남녀 비율" value={total > 0 ? `${Math.round(mT / total * 100)}:${Math.round(fT / total * 100)}${uT > 0 ? `:${Math.round(uT / total * 100)}` : ""}` : "-"} sub={`M ${fmt(mT)} · F ${fmt(fT)}${uT > 0 ? ` · ? ${fmt(uT)}` : ""}`} color={P.m} />
          <Stat label="주력 연령대" value={AGE_LABEL[topAge.a] || "-"} sub={`${fmt(topAge.M + topAge.F + topAge.U)}명`} color={P.f} />
        </div>
        {/* 수치 정의 안내 — 상단 '1차 모수'와 화면 지표의 산출 근거 차이 명시 (혼란 방지) */}
        <div style={{ padding: "0 28px 12px", fontSize: 10.5, color: P.sub, lineHeight: 1.5 }}>
          <b style={{ color: P.text }}>카드 이용자</b>는 카드 결제 데이터 기준 현재 필터 모수입니다. 상단 <b style={{ color: P.accent }}>1차 타겟 모수</b>는 전 데이터소스 통합 추정치로 데이터 정의가 달라 수치가 다를 수 있습니다.
          {responseMs && <span style={{ color: P.sub2, marginLeft: 8 }}>· 조회 {responseMs}ms{isLive ? " · LIVE" : ""}</span>}
        </div>

        <div style={{ padding: "0 28px 28px", display: "grid", gridTemplateColumns: "260px 1fr 240px", gap: 16 }}>
          {/* LEFT: 업종 */}
          <div style={{ background: P.card, borderRadius: 12, padding: 18, border: `1px solid ${P.border}` }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 14px", borderBottom: `2px solid ${P.accent}`, paddingBottom: 8 }}><Package size={15} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: P.accent }} />업종 소분류 TOP 12</h3>
            {industryData.map((it, i) => {
              const w = industryData[0] ? it.users / industryData[0].users * 100 : 0;
              const forced = industryOverrides[it.code] ?? PARTNER_MAP[it.code]; // 강제지정분류(오버라이드>하드코딩) 라벨
              const dbLabel = dbLabelMap[it.code];         // DB 정본(de_dmp_category_code) 라벨
              const isForced = forced != null;             // 강제지정분류 라벨인가
              const name = forced || dbLabel || it.code;   // 필터 클릭 기준값(* 미포함)
              return (
                <div key={i} onClick={() => { if (!middleCats.includes(name) && !majorCats.includes(name)) { setMiddleCats(prev => [...prev, name]); }}} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 7, cursor: "pointer", borderRadius: 4, padding: "1px 0", transition: "background .15s" }} onMouseEnter={e => (e.currentTarget.style.background = "var(--bg-elevated)")} onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                  <Tip content={isForced
                    ? <ForcedLabelTipBody code={it.code} dbLabel={dbLabel} forcedLabel={forced} />
                    : `코드번호: ${it.code}\nDB상 라벨: ${dbLabel || "—"}`}>
                    <span style={{ fontSize: 10, color: P.sub, width: 76, textAlign: "right", flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: "default" }}>{isForced ? <>{name}<span style={{ color: P.accent }}> *</span></> : name}</span>
                  </Tip>
                  <div style={{ flex: 1, height: 20, background: "var(--bg-elevated)", borderRadius: 4, overflow: "hidden" }}>
                    <div style={{ height: "100%", borderRadius: 4, width: `${w}%`, background: `linear-gradient(90deg, color-mix(in srgb, var(--accent) 53%, transparent), color-mix(in srgb, var(--accent) 7%, transparent))`, transition: "width .5s" }} />
                  </div>
                  <span style={{ fontSize: 9, color: P.sub, width: 42, textAlign: "right", flexShrink: 0 }}>{fmt(it.users)}</span>
                </div>
              );
            })}
          </div>

          {/* CENTER: Age×Sex */}
          <div style={{ background: P.card, borderRadius: 12, padding: 18, border: `1px solid ${P.border}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 14px", borderBottom: `2px solid ${P.accent}`, paddingBottom: 8 }}><BarChart3 size={15} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: P.accent }} />연령 × 성별 분포</h3>
              <div style={{ display: "flex", gap: 10, padding: "2px 0" }}>
                {[{ c: P.m, l: "남성" }, { c: P.f, l: "여성" }].map(x => (
                  <div key={x.l} style={{ display: "flex", alignItems: "center", gap: 4 }}><div style={{ width: 10, height: 10, borderRadius: 2, background: x.c }} /><span style={{ fontSize: 10, color: P.sub }}>{x.l}</span></div>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", gap: 18 }}>
              <div style={{ width: 120, flexShrink: 0 }}>
                <ResponsiveContainer width="100%" height={120}>
                  <PieChart><Pie data={pieData} cx="50%" cy="50%" innerRadius={36} outerRadius={54} dataKey="value" startAngle={90} endAngle={-270} strokeWidth={0}>{pieData.map((d, i) => <Cell key={i} fill={d.c} />)}</Pie>
                    <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: P.text }} formatter={(v: any) => [fmt(Number(v)), ""]} /></PieChart>
                </ResponsiveContainer>
                <div style={{ textAlign: "center" }}><div style={{ fontSize: 16, fontWeight: 800, color: P.text }}>{fmt(total)}</div><div style={{ fontSize: 9, color: P.sub }}>총 이용자</div></div>
              </div>
              <div style={{ flex: 1, height: 180 }}>
                <ResponsiveContainer>
                  <BarChart data={barData} barSize={14} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="name" tick={{ fontSize: 9, fill: P.sub }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 9, fill: P.sub }} axisLine={false} tickLine={false} tickFormatter={v => fmt(Number(v))} width={44} />
                    <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: P.text }} formatter={(v: any) => [fmt(Number(v)), ""]} />
                    <Bar dataKey="남성" fill={P.m} radius={[4, 4, 0, 0]} /><Bar dataKey="여성" fill={P.f} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            {/* Pyramid */}
            <div style={{ marginTop: 14, borderTop: `1px solid ${P.border}`, paddingTop: 12 }}>
              <p style={{ fontSize: 11, color: P.sub, margin: "0 0 8px", fontWeight: 600 }}>인구 피라미드</p>
              {ageChart.map((row, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 4, height: 22 }}>
                  <span style={{ fontSize: 10, color: P.sub, width: 36, textAlign: "right", flexShrink: 0 }}>{AGE_LABEL[row.a] || row.a}</span>
                  <div style={{ display: "flex", flex: 1, gap: 2 }}>
                    <div style={{ display: "flex", justifyContent: "flex-end", flex: 1 }}><div style={{ height: 18, background: `linear-gradient(270deg, ${P.m}, color-mix(in srgb, var(--male) 20%, transparent))`, borderRadius: "4px 0 0 4px", width: `${(row.M / maxBar) * 100}%`, minWidth: row.M > 0 ? 2 : 0, transition: "width .4s", display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 4 }}>{row.M > maxBar * .1 && <span style={{ fontSize: 8, color: "#fff", fontWeight: 700 }}>{fmt(row.M)}</span>}</div></div>
                    <div style={{ flex: 1 }}><div style={{ height: 18, background: `linear-gradient(90deg, ${P.f}, color-mix(in srgb, var(--female) 20%, transparent))`, borderRadius: "0 4px 4px 0", width: `${(row.F / maxBar) * 100}%`, minWidth: row.F > 0 ? 2 : 0, transition: "width .4s", display: "flex", alignItems: "center", paddingLeft: 4 }}>{row.F > maxBar * .1 && <span style={{ fontSize: 8, color: "#fff", fontWeight: 700 }}>{fmt(row.F)}</span>}</div></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: Region */}
          <div style={{ background: P.card, borderRadius: 12, padding: 18, border: `1px solid ${P.border}`, display: "flex", flexDirection: "column" }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 14px", borderBottom: `2px solid ${P.accent}`, paddingBottom: 8 }}><MapPin size={15} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: P.accent }} />{sidos.length === 1 ? `${sidos[0]} 시군구별` : "지역별 이용자"}</h3>
            <div style={{ flex: 1, overflow: "auto" }}>
              {regionRank.slice(0, 25).map((r, i) => {
                const pct = regionRank[0] ? (r.users / regionRank[0].users * 100) : 0;
                return (
                  <div key={i} onClick={() => { if (!sidos.includes(r.name)) setSidos(prev => [...prev, r.name]); }} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 0", borderBottom: "1px solid var(--border-soft)", cursor: "pointer", transition: "background .15s" }} onMouseEnter={e => (e.currentTarget.style.background = "var(--bg-elevated)")} onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                    <span style={{ width: 20, height: 20, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700, flexShrink: 0, background: i < 3 ? P.accent : "var(--border)", color: i < 3 ? "var(--card)" : P.sub }}>{i + 1}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}><span style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span><span style={{ fontSize: 10, fontWeight: 700, color: P.accent, flexShrink: 0 }}>{fmt(r.users)}</span></div>
                      <div style={{ height: 3, background: "var(--bg-elevated)", borderRadius: 2, overflow: "hidden" }}><div style={{ height: "100%", background: i < 3 ? P.accent : P.m, borderRadius: 2, width: `${pct}%`, transition: "width .4s", opacity: .65 }} /></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Amount Distribution */}
        {amountBuckets.length > 0 && (
          <div style={{ padding: "0 28px 20px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            {/* 금액 구간 분포 */}
            <div style={{ background: P.card, borderRadius: 12, padding: 18, border: `1px solid ${P.border}` }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 14px", borderBottom: `2px solid ${P.accent}`, paddingBottom: 8 }}><Wallet size={15} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: P.accent }} />결제 금액 구간 분포</h3>
              {(() => {
                const maxAds = Math.max(...amountBuckets.map(b => b.ads_count));
                const totalAds = amountBuckets.reduce((s, b) => s + b.ads_count, 0);
                return amountBuckets.map((b, i) => {
                  const pct = totalAds > 0 ? (b.ads_count / totalAds * 100) : 0;
                  return (
                    <div key={i} onClick={() => { if (b.bucket && !amountFilters.includes(b.bucket)) setAmountFilters(prev => [...prev, b.bucket]); }} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, cursor: "pointer", borderRadius: 4, transition: "background .15s" }} onMouseEnter={e => (e.currentTarget.style.background = "var(--bg-elevated)")} onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                      <span style={{ fontSize: 11, color: P.sub, width: 60, textAlign: "right", flexShrink: 0 }}>{b.label}</span>
                      <div style={{ flex: 1, height: 18, background: "var(--bg-elevated)", borderRadius: 4, overflow: "hidden", position: "relative" }}>
                        <div style={{ height: "100%", background: `hsl(${200 + i * 15}, 55%, ${55 + i * 3}%)`, borderRadius: 4, width: `${maxAds > 0 ? b.ads_count / maxAds * 100 : 0}%`, transition: "width .4s" }} />
                      </div>
                      <span style={{ fontSize: 10, color: P.sub, width: 40, textAlign: "right", flexShrink: 0 }}>{pct.toFixed(1)}%</span>
                    </div>
                  );
                });
              })()}
              <div style={{ fontSize: 10, color: P.sub, marginTop: 8, textAlign: "right" }}>총 {fmt(amountBuckets.reduce((s, b) => s + b.ads_count, 0))}건 · 카드 결제 기반</div>
            </div>
            {/* 금액 구간별 거래액 */}
            <div style={{ background: P.card, borderRadius: 12, padding: 18, border: `1px solid ${P.border}` }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 14px", borderBottom: `2px solid var(--warning)`, paddingBottom: 8 }}><CreditCard size={15} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: "var(--warning)" }} />구간별 거래액</h3>
              {(() => {
                const maxAmt = Math.max(...amountBuckets.map(b => b.total_amt));
                const totalAmt = amountBuckets.reduce((s, b) => s + b.total_amt, 0);
                return amountBuckets.map((b, i) => {
                  const pct = totalAmt > 0 ? (b.total_amt / totalAmt * 100) : 0;
                  const amtLabel = b.total_amt >= 1e12 ? `${(b.total_amt / 1e12).toFixed(1)}조` : b.total_amt >= 1e8 ? `${Math.round(b.total_amt / 1e8)}억` : fmt(b.total_amt);
                  return (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 11, color: P.sub, width: 60, textAlign: "right", flexShrink: 0 }}>{b.label}</span>
                      <div style={{ flex: 1, height: 18, background: "var(--bg-elevated)", borderRadius: 4, overflow: "hidden" }}>
                        <div style={{ height: "100%", background: `hsl(${35 + i * 5}, 75%, ${50 + i * 3}%)`, borderRadius: 4, width: `${maxAmt > 0 ? b.total_amt / maxAmt * 100 : 0}%`, transition: "width .4s" }} />
                      </div>
                      <span style={{ fontSize: 10, color: P.sub, width: 50, textAlign: "right", flexShrink: 0 }}>{amtLabel}</span>
                    </div>
                  );
                });
              })()}
              <div style={{ fontSize: 10, color: P.sub, marginTop: 8, textAlign: "right" }}>총 {amountBuckets.reduce((s, b) => s + b.total_amt, 0) >= 1e12 ? `${(amountBuckets.reduce((s, b) => s + b.total_amt, 0) / 1e12).toFixed(1)}조` : ""} · 카드 결제 기반</div>
            </div>
          </div>
        )}

        {/* Ad Engagement */}
        {adHourly.length > 0 && (
          <div style={{ padding: "0 28px 20px", display: "grid", gridTemplateColumns: "1fr 280px", gap: 16 }}>
            {/* 시간대별 광고 참여 */}
            <div style={{ background: P.card, borderRadius: 12, padding: 18, border: `1px solid ${P.border}` }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 14px", borderBottom: "2px solid var(--accent-2)", paddingBottom: 8 }}><BarChart3 size={15} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: "var(--accent-2)" }} />시간대별 광고 참여</h3>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 100 }}>
                {adHourly.map((h, i) => {
                  const maxU = Math.max(...adHourly.map(x => x.users));
                  const ht = maxU > 0 ? (h.users / maxU * 100) : 0;
                  const isPeak = h.users === maxU;
                  return (
                    <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div style={{ width: "100%", height: `${ht}%`, minHeight: 2, background: isPeak ? "var(--accent-2)" : "color-mix(in srgb, var(--accent-2) 45%, transparent)", borderRadius: "3px 3px 0 0", transition: "height .3s" }} />
                    </div>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 2, marginTop: 4 }}>
                {adHourly.map((h, i) => (
                  <div key={i} style={{ flex: 1, textAlign: "center", fontSize: 8, color: P.sub }}>{i % 3 === 0 ? `${h.hr}시` : ""}</div>
                ))}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
                <span style={{ fontSize: 10, color: P.sub }}>피크: {adHourly.reduce((m, h) => h.users > m.users ? h : m, adHourly[0]).hr}시 ({fmt(adHourly.reduce((m, h) => h.users > m.users ? h : m, adHourly[0]).users)}명)</span>
                <span style={{ fontSize: 10, color: P.sub }}>총 {fmt(adHourly.reduce((s, h) => s + h.clicks, 0))} 클릭</span>
              </div>
            </div>
            {/* OS별 광고 참여 */}
            <div style={{ background: P.card, borderRadius: 12, padding: 18, border: `1px solid ${P.border}` }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: "0 0 14px", borderBottom: "2px solid var(--success)", paddingBottom: 8 }}><Smartphone size={15} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: "var(--success)" }} />OS별 광고 참여</h3>
              {(() => {
                const totalUsers = adOs.reduce((s, o) => s + o.users, 0);
                const colors: Record<string, string> = { Android: "#3DDC84", iOS: "#007AFF", "기타": "var(--neutral)" };
                return adOs.map((o, i) => {
                  const pct = totalUsers > 0 ? (o.users / totalUsers * 100) : 0;
                  const ctr = o.imps > 0 ? (o.clicks / o.imps * 100).toFixed(2) : "0";
                  return (
                    <div key={i} style={{ marginBottom: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>{o.os}</span>
                        <span style={{ fontSize: 11, color: P.sub }}>{pct.toFixed(1)}%</span>
                      </div>
                      <div style={{ height: 20, background: "var(--bg-elevated)", borderRadius: 4, overflow: "hidden" }}>
                        <div style={{ height: "100%", background: colors[o.os] || "var(--neutral)", borderRadius: 4, width: `${pct}%`, transition: "width .4s" }} />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
                        <span style={{ fontSize: 9, color: P.sub }}>{fmt(o.users)}명</span>
                        <span style={{ fontSize: 9, color: P.sub }}>CTR {ctr}%</span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}

        {/* Shopping Categories */}
        {shopCategories.length > 0 && (
          <div style={{ padding: "0 28px 28px" }}>
            <div style={{ background: P.card, borderRadius: 12, padding: 18, border: `1px solid ${P.border}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <h3 style={{ fontSize: 13, fontWeight: 700, margin: 0, borderBottom: `2px solid ${P.accent}`, paddingBottom: 8 }}><ShoppingCart size={15} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6, color: P.accent }} />쇼핑 카테고리 (최근 1주)</h3>
                <span style={{ fontSize: 10, color: P.sub }}>쿠팡 결제 기반 · {shopCategories.reduce((s, c) => s + c.cnt, 0).toLocaleString()}건</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
                {shopCategories.slice(0, 12).map((cat, i) => {
                  const cc = SHOP_CAT_COLORS[cat.name] || SHOP_CAT_COLORS["기타"];
                  const totalCnt = shopCategories.reduce((s, c) => s + c.cnt, 0);
                  const pct = totalCnt > 0 ? (cat.cnt / totalCnt * 100).toFixed(1) : "0";
                  const isSelected = shopCats.includes(cat.name);
                  return (
                    <div key={i} style={{ background: isSelected ? cc.bg : cc.bg + "44", borderRadius: 10, padding: "10px 12px", border: `1px solid ${isSelected ? cc.fg : cc.fg + "22"}`, transition: "all .15s" }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: cc.fg, marginBottom: 4 }}>{cat.name}{isSelected && " ✓"}</div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: P.text }}>{fmt(cat.cnt)}<span style={{ fontSize: 10, fontWeight: 400, color: P.sub }}>건</span></div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                        <div style={{ flex: 1, height: 4, background: "var(--border)", borderRadius: 2, overflow: "hidden", marginRight: 6 }}>
                          <div style={{ height: "100%", background: cc.fg, borderRadius: 2, width: `${pct}%`, transition: "width .4s", opacity: .7 }} />
                        </div>
                        <span style={{ fontSize: 9, color: P.sub, fontWeight: 600, flexShrink: 0 }}>{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </>)}

      {tab === "spending" && <SpendingTab sido={sidos.length ? sidos[0] : "전체"} sex={sexes.length ? sexes[0] : "all"} age={ages.length ? ages[0] : "all"} ymFrom={ymFrom} ymTo={ymTo} />}
      {tab === "cards" && <CardComparisonTab ymFrom={ymFrom} ymTo={ymTo} />}
      {tab === "aiexplore" && <AiExploreTab onGoToTargets={() => setTab("targets")} />}
      {tab === "exports" && <ExportHistoryTab userRole={user.role} />}
      {tab === "media" && <MediaPerformanceTab />}
      {tab === "shopping" && <ShoppingProductsTab />}
      {(tab === "subway" || tab === "bus") && <TransitSegment tab={tab} sidos={sidos} sexes={sexes} ages={ages} ymFrom={ymFrom} ymTo={ymTo} />}
      {tab === "membership" && <MembershipSegment sidos={sidos} sexes={sexes} ages={ages} />}
      {tab === "sysmap" && <SystemMappingTab />}
      {tab === "persona" && (
        <PersonaStudio
          user={user}
          personas={personas}
          personaIds={personaIds}
          onPersonasChange={(list) => { setPersonas(list); savePersonas(list); }}
          onApply={applyPersonas}
          onGoExplore={() => setTab("card")}
          onAddToCart={addPersonaToCart}
        />
      )}
      {tab === "targets" && <TargetAudienceTab user={user} />}
      {tab === "home" && <HomeDashboard user={user} onNavigate={setTab} />}

      {/* ── 오디언스 카트 드로어 + 담기 토스트 ── */}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} userId={user.id} onGoToTargets={() => { setCartOpen(false); setTab("targets"); }} />
      {cartToast && (
        <div style={{ position: "fixed", bottom: 26, right: 26, zIndex: 320, background: P.card, border: `1px solid ${P.border}`, borderLeft: `3px solid ${P.accent}`, borderRadius: 10, boxShadow: P.shadowLg, padding: "10px 16px", fontSize: 12.5, fontWeight: 600, color: P.text, display: "flex", alignItems: "center", gap: 8 }}>
          <ShoppingCart size={14} strokeWidth={2.2} style={{ color: P.accent }} />
          {cartToast}
          <button onClick={() => { setCartToast(""); setCartOpen(true); }} style={{ marginLeft: 4, background: "none", border: "none", cursor: "pointer", color: P.accent, fontSize: 12, fontWeight: 700 }}>카트 보기</button>
        </div>
      )}

      {/* EXPORT MODAL */}
      {exportOpen && (
        <div style={{ position: "fixed", inset: 0, background: "var(--scrim)", backdropFilter: "blur(2px)", WebkitBackdropFilter: "blur(2px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }} onClick={() => !exporting && setExportOpen(false)}>
          <div style={{ background: P.card, borderRadius: 16, padding: 28, border: `1px solid ${P.border}`, width: 460, maxWidth: "90vw" }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontSize: 16, fontWeight: 800, margin: "0 0 16px", color: P.accent }}><Send size={16} strokeWidth={2.2} style={{ verticalAlign: "-2px", marginRight: 7, color: P.accent }} />런컴 타겟 전송</h3>
            <div style={{ fontSize: 12, color: P.sub, marginBottom: 6 }}>타겟 소스</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <button disabled={exporting} onClick={() => setExportSource("filter")} style={{ flex: 1, padding: "8px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: exporting ? "not-allowed" : "pointer", opacity: exporting ? 0.5 : 1, background: exportSource === "filter" ? P.glow : P.bg, color: exportSource === "filter" ? P.accent : P.sub, border: `1px solid ${exportSource === "filter" ? P.accent : P.border}` }}><SlidersHorizontal size={13} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 5 }} />필터 조건</button>
              <button disabled={exporting} onClick={() => setExportSource("audience")} style={{ flex: 1, padding: "8px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: exporting ? "not-allowed" : "pointer", opacity: exporting ? 0.5 : 1, background: exportSource === "audience" ? P.glow : P.bg, color: exportSource === "audience" ? P.accent : P.sub, border: `1px solid ${exportSource === "audience" ? P.accent : P.border}` }}><Bot size={13} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 5 }} />AI 오디언스</button>
            </div>
            {exportSource === "audience" && (
              <>
                <div style={{ fontSize: 12, color: P.sub, marginBottom: 6 }}>AI 오디언스 선택</div>
                <select value={audienceTable} onChange={e => setAudienceTable(e.target.value)} disabled={exporting}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: `1px solid ${P.border}`, background: P.bg, color: P.text, fontSize: 13, outline: "none", boxSizing: "border-box", marginBottom: 16, opacity: exporting ? 0.5 : 1, cursor: exporting ? "not-allowed" : "pointer" }}>
                  {aiTables.length > 0 && (
                    <optgroup label="내가 생성한 오디언스 (퀵 AI)">
                      {aiTables.map(t => <option key={t.table} value={t.table}>{t.label}</option>)}
                    </optgroup>
                  )}
                  <optgroup label="기본 제공 (AI 모델)">
                    <option value="response_cat_a_audience">반응예측 cat_A (30만 · lift 6.55×)</option>
                    <option value="lookalike_shop_v2_audience">룩어라이크 쇼핑 v2 (50만 · lift 4.08×)</option>
                    <option value="lookalike_shop_v1_audience">룩어라이크 쇼핑 v1 (50만 · 구버전)</option>
                  </optgroup>
                </select>
              </>
            )}
            {exportSource === "filter" && (<>
            <div style={{ fontSize: 12, color: P.sub, marginBottom: 12 }}>현재 필터 조건</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
              <span style={{ padding: "4px 10px", borderRadius: 6, background: P.bg, fontSize: 11, border: `1px solid ${P.border}` }}>시도: {sidos.length ? sidos.join(", ") : "전국"}</span>
              <span style={{ padding: "4px 10px", borderRadius: 6, background: P.bg, fontSize: 11, border: `1px solid ${P.border}` }}>성별: {sexes.length ? sexes.map(s => s === "M" ? "남성" : s === "F" ? "여성" : "알수없음").join(", ") : "전체"}</span>
              <span style={{ padding: "4px 10px", borderRadius: 6, background: P.bg, fontSize: 11, border: `1px solid ${P.border}` }}>연령: {ages.length ? ages.map(a => AGE_LABEL[a]).join(", ") : "전체"}</span>
              {majorCats.length > 0 && <span style={{ padding: "4px 10px", borderRadius: 6, background: P.bg, fontSize: 11, border: `1px solid color-mix(in srgb, var(--accent) 27%, transparent)`, color: P.accent, fontWeight: 600 }}>업종: {middleCats.length ? middleCats.join(", ") : majorCats.join(", ")}</span>}
              {shopCats.length > 0 && <span style={{ padding: "4px 10px", borderRadius: 6, background: "var(--badge-warning-bg)", fontSize: 11, border: "1px solid var(--badge-warning-bg)", color: "var(--badge-warning-fg)", fontWeight: 600 }}>쇼핑: {shopCats.join(", ")}</span>}
              {amountFilters.length > 0 && <span style={{ padding: "4px 10px", borderRadius: 6, background: "var(--badge-violet-bg)", fontSize: 11, border: "1px solid var(--badge-violet-bg)", color: "var(--badge-violet-fg)", fontWeight: 600 }}>금액: {amountFilters.map(a => ({under_5k:"~5천","5k_10k":"5천~1만","10k_30k":"1~3만","30k_50k":"3~5만","50k_100k":"5~10만","100k_300k":"10~30만",over_300k:"30만~"} as Record<string,string>)[a] || a).join(", ")}</span>}
              {uploadSession && uploadInfo && <span style={{ padding: "4px 10px", borderRadius: 6, background: "var(--badge-info-bg)", fontSize: 11, border: "1px solid var(--badge-info-bg)", color: "var(--badge-info-fg)", fontWeight: 600 }}>ADID {fmt(uploadInfo.matched)}건 매칭</span>}
              {cardCompanies.length > 0 && <span style={{ padding: "4px 10px", borderRadius: 6, background: "var(--badge-sky-bg)", fontSize: 11, border: "1px solid var(--badge-sky-bg)", color: "var(--badge-sky-fg)", fontWeight: 600 }}>매체: {cardCompanies.join(", ")}</span>}
              {telecoms.length > 0 && <span style={{ padding: "4px 10px", borderRadius: 6, background: "var(--badge-success-bg)", fontSize: 11, border: "1px solid var(--badge-success-bg)", color: "var(--badge-success-fg)", fontWeight: 600 }}>통신: {telecoms.map(t => ({K:"KT",T:"SKT",U:"LG U+",Z:"알뜰폰"} as Record<string,string>)[t] || t).join(", ")}</span>}
              {mobileBrands.length > 0 && <span style={{ padding: "4px 10px", borderRadius: 6, background: "var(--badge-violet-bg)", fontSize: 11, border: "1px solid var(--badge-violet-bg)", color: "var(--badge-violet-fg)", fontWeight: 600 }}>단말: {mobileBrands.map(b => ({Apple:"애플",SAMSUNG:"삼성",LG:"LG",ZTE:"ZTE",XIAOMI:"샤오미"} as Record<string,string>)[b] || b).join(", ")}</span>}
              {audCats.length > 0 && <span style={{ padding: "4px 10px", borderRadius: 6, background: "var(--badge-violet-bg)", fontSize: 11, border: "1px solid var(--badge-violet-bg)", color: "var(--badge-violet-fg)", fontWeight: 600 }}>소비: {audCats.join(", ")}</span>}
              {apprlValueC && tab === "card" && <span style={{ padding: "4px 10px", borderRadius: 6, background: "var(--badge-violet-bg)", fontSize: 11, border: "1px solid var(--badge-violet-bg)", color: "var(--badge-violet-fg)", fontWeight: 600 }}>{apprlMetric === "cnt" ? "승인횟수" : "승인금액"}({apprlPeriod}일) {apprlOper === "between" ? `${apprlValueC}~${apprlValue2C || apprlValueC}` : `${apprlOper} ${apprlValueC}`}</span>}
              <span style={{ padding: "4px 10px", borderRadius: 6, background: P.glow, fontSize: 11, fontWeight: 700, color: P.accent, border: `1px solid color-mix(in srgb, var(--accent) 27%, transparent)` }}>예상 {segEstimate ? fmt(segEstimate.estimated_audience) : fmt(total)}명</span>
            </div>
            </>)}
            <div style={{ fontSize: 12, color: P.sub, marginBottom: 6 }}>그룹명 (세그먼트 이름)</div>
            <input value={exportName} onChange={e => setExportName(e.target.value)}
              placeholder={`DMP_${new Date().toISOString().slice(2,10).replace(/-/g,"")}${filterParts.length ? "_" + filterParts.join("_") : ""}`}
              style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: `1px solid ${P.border}`, background: P.bg, color: P.text, fontSize: 13, outline: "none", boxSizing: "border-box", marginBottom: 12 }} />
            <div style={{ fontSize: 12, color: P.sub, marginBottom: 6 }}>메모 (선택)</div>
            <input value={exportMemo} onChange={e => setExportMemo(e.target.value)}
              placeholder="전송 목적, 캠페인명 등"
              style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: `1px solid ${P.border}`, background: P.bg, color: P.text, fontSize: 13, outline: "none", boxSizing: "border-box", marginBottom: 16 }} />
            {!exportResult && !exporting && (
              <div style={{ display: "flex", gap: 10 }}>
                <button onClick={() => handleExport("dev")} style={{ flex: 1, padding: "10px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer", background: P.bg, color: P.f, border: `1px solid color-mix(in srgb, var(--female) 27%, transparent)` }}><FlaskConical size={13} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 5 }} />개발 전송</button>
                <button onClick={() => handleExport("prod")} disabled={exportSource === "audience"} title={exportSource === "audience" ? "AI 오디언스 상용 전송은 7/12 승자 확정 + PO 승인 후 활성화됩니다" : undefined} style={{ flex: 1, padding: "10px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: exportSource === "audience" ? "not-allowed" : "pointer", opacity: exportSource === "audience" ? 0.45 : 1, background: "linear-gradient(135deg, var(--male), var(--accent))", color: "#fff", border: "none" }}><Rocket size={13} strokeWidth={2.2} style={{ verticalAlign: "-2px", marginRight: 5 }} />상용 전송</button>
              </div>
            )}
            {exporting && <div style={{ textAlign: "center", padding: 20, fontSize: 13, color: P.accent }}><Loader2 size={14} strokeWidth={2} style={{ verticalAlign: "-2px", marginRight: 6 }} />ADID 추출 → S3 업로드 → 런컴 API 전송 중...</div>}
            {exportResult && (
              <div style={{ marginTop: 4, padding: 14, borderRadius: 8, fontSize: 12, background: exportResult.success ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)", border: `1px solid ${exportResult.success ? P.green : "var(--danger)"}44` }}>
                {exportResult.success ? (<><div style={{ fontWeight: 700, color: P.green, marginBottom: 8 }}><CheckCircle2 size={14} strokeWidth={2.2} style={{ verticalAlign: "-2px", marginRight: 6 }} />전송 성공!</div><div>런컴 ID: <strong>{exportResult.data.runcomm_target_id}</strong></div><div>ADID 건수: <strong>{fmt(exportResult.data.ads_id_count)}</strong></div><div>환경: <strong>{exportResult.data.env}</strong></div><div style={{ color: P.sub, marginTop: 4 }}>소요: {exportResult.meta?.elapsed_ms}ms</div></>
                ) : (<><div style={{ fontWeight: 700, color: "var(--danger)", marginBottom: 4 }}><XCircle size={14} strokeWidth={2.2} style={{ verticalAlign: "-2px", marginRight: 6 }} />전송 실패</div><div style={{ color: P.sub }}>{exportResult.error}</div></>)}
                <button onClick={() => setExportOpen(false)} style={{ marginTop: 12, width: "100%", padding: "8px", borderRadius: 8, fontSize: 12, background: P.bg, color: P.sub, border: `1px solid ${P.border}`, cursor: "pointer" }}>닫기</button>
              </div>
            )}
          </div>
        </div>
      )}

      <footer style={{ textAlign: "center", padding: "14px 0 20px", fontSize: 10, color: "rgba(107,122,153,.5)", borderTop: `1px solid ${P.border}` }}>
        {isLive ? `LIVE · Supabase RPC ${responseMs}ms` : "Static Fallback"} · BizSpring DMP · 13큐브 · 15키
      </footer>
      </div>{/* /main column */}
    </div>
  );
}

