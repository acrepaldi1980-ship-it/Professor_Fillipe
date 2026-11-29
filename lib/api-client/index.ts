// The only path from app screens to data (spec 10.6.1). All routes live under /api/v1,
// authenticated with a Bearer token (no cookies), and every call sends X-App-Version / X-Platform.
import { getLanguage, LANG_INFO, type Lang } from "@/lib/i18n";
import { getPlatform } from "@/lib/platform";

export const API_BASE = "/api/v1";
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";

let accessToken: string | null = null;
export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function apiHeaders(extra?: HeadersInit): Headers {
  const h = new Headers(extra);
  h.set("X-App-Version", APP_VERSION);
  h.set("X-Platform", getPlatform().name);
  if (accessToken) h.set("Authorization", `Bearer ${accessToken}`);
  return h;
}

export async function apiFetch(path: string, init: RequestInit = {}) {
  return fetch(`${API_BASE}${path}`, { ...init, headers: apiHeaders(init.headers) });
}

/** An API error: the message stays `api_error_<status>`; `data` carries the body (e.g. {error:"limit", plan, upgrade}). */
export class ApiError extends Error {
  constructor(public status: number, public data: Record<string, unknown> = {}) {
    super(`api_error_${status}`);
  }
}
/** The student's plan limit was reached / the feature belongs to another plan: the screens then invite to subscribe. */
export const isPlanBlock = (e: unknown): e is ApiError => e instanceof ApiError && ((e.status === 429 && e.data.error === "limit") || (e.status === 403 && e.data.error === "plan_required"));

export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = apiHeaders(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return (await res.json()) as T;
}

/** Public catalog data (Bible text, original words, cross-references): no token is sent, so the CDN can answer from its cache (a request with a token always goes to the server). */
export async function publicJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { headers: { "X-App-Version": APP_VERSION, "X-Platform": getPlatform().name } });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return (await res.json()) as T;
}

// ---- Teacher, voice and Bible endpoints (spec 10.5) ----
import type { TeacherResponse } from "@/lib/teacher/schema";

export interface TurnMeta {
  intent: string;
  tier: string;
  words: number;
  latencyMs: number;
  /** Id of the saved teacher message (absent for pastoral turns, which store nothing). */
  messageId?: string;
}

/** Wakes the server parts a first question needs (search model, databases, voice) so the first answer is not slow. At most once every 8 minutes; never throws. */
let lastWarm = 0;
export function warmUp() {
  if (Date.now() - lastWarm < 8 * 60_000) return;
  lastWarm = Date.now();
  void fetch(`${API_BASE}/warmup`, { signal: AbortSignal.timeout(60000) }).catch(() => undefined);
}

/** One teacher turn over SSE. A turn that fails for a passing reason (server error, dropped connection, no answer in 50 s) is tried once more by itself:
 *  the student should get an answer, not an error to retry by hand. Errors that repeating cannot fix (login, plan limit, rate limit) come straight back. */
export async function teacherTurn(
  body: Parameters<typeof teacherTurnOnce>[0],
  signal?: AbortSignal,
  /** Called when the server finishes saving the answer (the message id arrives here, after the answer itself). */
  onDone?: (meta: TurnMeta) => void,
  /** Streaming: the speech written so far, while the teacher is still answering ("" = start over). It is provisional: the final answer replaces it. */
  onDelta?: (speech: string) => void,
): Promise<{ response: TeacherResponse; meta: TurnMeta }> {
  const attempt = () => teacherTurnOnce(body, signal ? AbortSignal.any([signal, AbortSignal.timeout(50000)]) : AbortSignal.timeout(50000), onDone, onDelta);
  try {
    return await attempt();
  } catch (e) {
    if (signal?.aborted) throw e;
    const status = e instanceof ApiError ? e.status : 0;
    const passing = status === 0 || status >= 500; // 0: network, timeout, "turn_failed"
    if (!passing) throw e;
    await new Promise((r) => setTimeout(r, 700));
    return attempt();
  }
}

async function teacherTurnOnce(
  body: { sessionId: string; text: string; intent?: string; scene?: { env: string; x: number; z: number; yaw: number; hotspot?: string | null; station?: number | null }; josephus?: { work: "ant" | "war" | "life" | "apion"; book: number; chapter: number }; historian?: { id: string; passage?: string; unit?: { work: string; ord: number } }; pano?: { tour: string; scene: string; hotspot?: string | null; yaw?: number; pitch?: number } },
  signal?: AbortSignal,
  onDone?: (meta: TurnMeta) => void,
  onDelta?: (speech: string) => void,
): Promise<{ response: TeacherResponse; meta: TurnMeta }> {
  const res = await apiFetch("/teacher/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) throw new ApiError(res.status, await res.json().catch(() => ({})));
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  // Resolves as soon as the answer ("structured") arrives; the rest of the stream (saving, "done" with the message id) is read in the background.
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (e: unknown) => { if (!settled) { settled = true; reject(e); } };
    (async () => {
      let response: TeacherResponse | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const event = /^event: (.+)$/m.exec(block)?.[1];
          const data = /^data: (.+)$/m.exec(block)?.[1];
          if (!event || !data) continue;
          if (event === "speech_delta") {
            try { if (!response) onDelta?.((JSON.parse(data) as { speech?: string }).speech ?? ""); } catch { /* a broken piece is skipped */ }
          } else if (event === "structured") {
            response = JSON.parse(data);
            if (!settled) { settled = true; resolve({ response: response!, meta: { intent: "ask", tier: "fast", words: 0, latencyMs: 0 } }); }
          } else if (event === "done") {
            const meta = JSON.parse(data) as TurnMeta;
            if (!settled && response) { settled = true; resolve({ response, meta }); }
            onDone?.(meta);
          } else if (event === "error" && !response) throw new Error("turn_failed");
        }
      }
      if (!response) throw new Error("turn_failed");
    })().catch(fail);
  });
}

export async function transcribeAudio(audio: Blob): Promise<{ text: string; confidence?: number }> {
  const form = new FormData();
  form.set("audio", audio, "audio.webm");
  form.set("lang", LANG_INFO[getLanguage()].short);
  const res = await apiFetch("/voice/transcribe", { method: "POST", body: form });
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  return res.json();
}

let lastVoiceWarm = 0;
/** Wakes the server voice (model load takes seconds on the first call after a pause) while the student reads or the teacher thinks. At most once every 4 minutes. */
export function warmVoice(): void {
  if (Date.now() - lastVoiceWarm < 4 * 60_000) return;
  lastVoiceWarm = Date.now();
  void apiFetch("/voice/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Olá.", warm: true }) }).catch(() => { lastVoiceWarm = 0; });
}

export async function speakSentence(text: string, signal?: AbortSignal): Promise<Blob> {
  const res = await apiFetch("/voice/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, lang: getLanguage() }),
    signal,
  });
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  return res.blob();
}

interface SpokenClip { blob: Blob; voice: string }
async function fetchClip(text: string, only?: string): Promise<SpokenClip> {
  const res = await apiFetch("/voice/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang: getLanguage(), ...(only ? { only } : {}) }) });
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  return { blob: await res.blob(), voice: res.headers.get("x-voice") ?? "unknown" };
}
let lastVoice: string | null = null; // the voice that answered last time: the best guess for the next answer

/**
 * One voice for a whole answer. The sentences are requested in parallel; the first one may fall back to another voice when the main one is slow,
 * and the others must then match it (a voice that changes in the middle of an answer sounds wrong). Create one per answer.
 */
export function answerVoice(): (sentence: string, index: number) => Promise<Blob> {
  let decide!: (voice: string) => void;
  const decided = new Promise<string>((r) => { decide = r; });
  return async (sentence, index) => {
    if (index === 0) {
      try { const c = await fetchClip(sentence); lastVoice = c.voice; decide(c.voice); return c.blob; } catch (e) { decide("none"); throw e; }
    }
    const guess = lastVoice ?? "remote";
    const attempt = guess === "piper" ? null : fetchClip(sentence, guess).catch(() => null); // started now, in parallel with the first sentence
    const voice = await decided;
    if (voice === "none") throw new Error("no_voice");
    if (attempt && voice === guess) { const c = await attempt; if (c) return c.blob; }
    for (let k = 0; k < 2; k++) { try { return (await fetchClip(sentence, voice)).blob; } catch { /* the slow voice may need one more try */ } }
    return (await fetchClip(sentence)).blob; // last resort: any voice
  };
}

export async function getBibleVerses(version: string, ref: string) {
  return publicJson<{ version: string; ref: string; verses: { ref: string; text: string }[] }>(`/bible/${version}/${ref}`);
}

// ---- Account, profile and sessions ----
export interface MeResponse {
  user: { id: string; email?: string };
  profile: { locale?: string; first_topic?: string | null; level?: string | null; level_score?: number | null; goals?: string[]; preferred_formats?: string[]; daily_minutes?: number | null; display_name: string | null; preferred_name: string | null; birth_date: string | null; is_minor: boolean; ui_prefs: Record<string, unknown>; role: string } | null;
  consents: Record<string, { granted: boolean; version: string }>;
  termsVersion: string;
  onboarding: { needsConsent: boolean; needsReligiousChoice: boolean; needsInterview: boolean };
}

export const getMe = () => apiJson<MeResponse>("/me");
export const saveMe = (body: Record<string, unknown>) => apiJson<{ ok: true }>("/me", { method: "PUT", body: JSON.stringify(body) });
export const saveConsent = (kind: string, granted: boolean) => apiJson<{ ok: true }>("/consents", { method: "POST", body: JSON.stringify({ kind, granted }) });
export const createSession = (mode = "free", context?: Record<string, unknown>, churchLessonId?: string, trail?: { pathId: string; pathDay: number }, theology?: { topicId: string; level?: "beginner" | "intermediate" | "advanced" | "ministerial" }) => apiJson<{ sessionId: string }>("/sessions", { method: "POST", body: JSON.stringify({ mode, context, churchLessonId, ...(trail ?? {}), ...(theology ? { theology } : {}) }) });
export async function deleteAccount(): Promise<void> {
  const res = await apiFetch("/account", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "EXCLUIR" }) });
  if (!res.ok) throw new Error(`api_error_${res.status}`);
}
export async function exportMyData(): Promise<Blob> {
  const res = await apiFetch("/account/export");
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  return res.blob();
}
export const getConfig = () => apiJson<{ minVersion: string; flags: Record<string, boolean> }>("/config");

export interface SourceWork {
  id: string;
  title: string;
  authors: string[];
  pub_year: number | null;
  language: string;
  kind: string;
  tradition: string;
  license: string;
  credit_text: string | null;
  source_url: string | null;
}

export async function getSources(): Promise<SourceWork[]> {
  return (await apiJson<{ works: SourceWork[] }>("/sources")).works;
}

export interface LibraryAdminReport {
  works: { total: number; byKind: { name: string; works: number }[]; byTradition: { name: string; works: number }[]; byLanguage: { name: string; works: number }[]; byLicense: { name: string; works: number }[] };
  libraryChunks: { kind: string; tradition: string; n: number }[];
  review: { total: number; items: { id: string; title: string; authors: string; reason: string }[] };
}

export async function getLibraryAdminReport(): Promise<LibraryAdminReport> {
  return apiJson<LibraryAdminReport>("/admin/library");
}

// ---- Own notes review (Prompt 1.4, spec 8.11) ----
export type NoteStatus = "draft" | "in_review" | "approved" | "published";
export interface NoteListItem { id: string; kind: string; book_code: string | null; ref_range: string | null; title: string; status: NoteStatus; originality_score: number | null; rewrite_count: number; updated_at: string }
export interface NoteDetail extends NoteListItem {
  body: string;
  sources: { type: string; id: string; label: string }[];
  originality_report: { threshold: number; maxSimilarity: number; rewrites: number; paragraphs: { index: number; ngram: number; cosine: number; similarity: number; source: string | null; flagged: boolean }[] } | null;
}
export interface NoteComment { id: string; user_id: string; body: string; created_at: string }

export const listNotes = (status?: NoteStatus) => apiJson<{ role: "reviewer" | "admin"; items: NoteListItem[] }>(`/admin/notes${status ? `?status=${status}` : ""}`);
export const getNote = (id: string) => apiJson<{ role: "reviewer" | "admin"; note: NoteDetail; comments: NoteComment[] }>(`/admin/notes/${id}`);
export const patchNote = (id: string, body: { status?: NoteStatus; body?: string; title?: string }) => apiJson<{ ok: boolean; status: NoteStatus }>(`/admin/notes/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const commentNote = (id: string, body: string) => apiJson<{ ok: boolean }>(`/admin/notes/${id}/comments`, { method: "POST", body: JSON.stringify({ body }) });

export const flagAnswer = (messageId: string, reason?: string) => apiJson<{ ok: boolean }>("/teacher/flag", { method: "POST", body: JSON.stringify({ messageId, reason }) });
export const closeSession = (sessionId: string) => apiJson<{ ok: boolean; summarized: boolean }>(`/sessions/${sessionId}/close`, { method: "POST" });
export interface BibleVersionInfo { id: string; name: string; abbreviation: string; language: string; audience: string }
export const getLenses = () => apiJson<{ lenses: string[]; available: string[]; versions: BibleVersionInfo[]; main_version_id: string; compare_version_ids: string[] }>("/preferences");
export const saveVersions = (main_version_id: string, compare_version_ids: string[]) => apiJson<{ ok: boolean }>("/preferences", { method: "PUT", body: JSON.stringify({ main_version_id, compare_version_ids }) });
export const saveLensesApi = (lenses: string[]) => apiJson<{ ok: boolean }>("/preferences", { method: "PUT", body: JSON.stringify({ lenses }) });

// ---- Interview, level and settings (Prompt 1.7) ----
export interface InterviewAnswers {
  preferred_name: string;
  study_experience: "starting" | "lt_2y" | "2_10y" | "gt_10y";
  goals: string[];
  ministry_role?: string;
  teaching_age_group?: string;
  daily_minutes: number;
  preferred_formats: string[];
  first_topic: string;
}
export const submitInterview = (a: InterviewAnswers) => apiJson<{ score: number; level: "iniciante" | "intermediário" | "avançado" }>("/me/interview", { method: "POST", body: JSON.stringify(a) });
export const getLevel = () => apiJson<{ level: string; suggestion: string | null }>("/me/level");
export const setLevel = (level: string) => apiJson<{ ok: boolean }>("/me/level", { method: "POST", body: JSON.stringify({ level }) });

// ---- Guided modes: live document and PDF (Prompt 1.8) ----
export interface SessionDocument { mode: "free" | "lesson" | "sermon" | "deep" | string; context: Record<string, unknown>; doc: Record<string, unknown> | null; gaps: string[]; gapKeys?: string[] }
export const getSessionDocument = (sessionId: string) => apiJson<SessionDocument>(`/sessions/${sessionId}/document`);
export interface SuggestResult { doc: Record<string, unknown>; gaps: string[]; gapKeys: string[] }
export async function suggestDocumentSection(sessionId: string, section: string, instruction?: string): Promise<SuggestResult> {
  const res = await apiFetch(`/sessions/${sessionId}/document/suggest`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ section, instruction }) });
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  return res.json();
}
export const saveSessionDocument = (sessionId: string, patch: Record<string, unknown>) => apiJson<{ ok: boolean }>(`/sessions/${sessionId}/document`, { method: "PUT", body: JSON.stringify({ patch }) });
export const getSermonTypes = () => apiJson<{ types: { name: string; definition: string }[] }>("/sermon-types");
export async function downloadSessionPdf(sessionId: string): Promise<void> {
  const res = await apiFetch(`/sessions/${sessionId}/pdf`);
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  const cd = res.headers.get("Content-Disposition") ?? "";
  await getPlatform().files.save(/filename="([^"]+)"/.exec(cd)?.[1] ?? "documento.pdf", await res.blob());
}

// ---- Visuals: maps and timelines (Prompt 1.9) ----
export async function getMapRoute(id: string): Promise<{ id: string; name: string; steps: { text: string; steps: import("@/lib/visuals/route-data").RouteStep[] }; sources: string[] }> {
  return (await apiJson<{ route: { id: string; name: string; steps: { text: string; steps: import("@/lib/visuals/route-data").RouteStep[] }; sources: string[] } }>(`/visuals/maps?id=${encodeURIComponent(id)}`)).route;
}
export async function getTimeline(id: string): Promise<{ id: string; name: string; events: import("@/lib/visuals/timeline-data").TimelineEvent[] }> {
  return (await apiJson<{ timeline: { id: string; name: string; events: import("@/lib/visuals/timeline-data").TimelineEvent[] } }>(`/visuals/timelines?id=${encodeURIComponent(id)}`)).timeline;
}
export async function listVisuals(): Promise<{ maps: { id: string; name: string }[]; timelines: { id: string; name: string }[]; models: CatalogModel[]; themes: string[] }> {
  const [m, t, d] = await Promise.all([apiJson<{ routes: { id: string; name: string }[] }>("/visuals/maps"), apiJson<{ timelines: { id: string; name: string }[] }>("/visuals/timelines"), apiJson<{ models: CatalogModel[]; themes: string[] }>("/visuals/models")]);
  return { maps: m.routes, timelines: t.timelines, models: d.models, themes: d.themes };
}

export type IllustrationResult = { status: "ok"; hash: string; alt: string } | { status: "refused" | "limit" | "unavailable" };
export async function requestIllustration(prompt: string, alt?: string): Promise<IllustrationResult> {
  const res = await apiFetch("/visuals/illustration", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, alt }) });
  const body = (await res.json().catch(() => ({ status: "unavailable" }))) as IllustrationResult;
  if (res.status === 401) throw new Error("api_error_401");
  return body;
}
export async function getIllustrationBlob(hash: string): Promise<Blob> {
  const res = await apiFetch(`/visuals/illustration/${hash}`);
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  return res.blob();
}

// ---- Closing, review and notebook (Prompt 1.10) ----
import type { MindMapData } from "@/components/review/MindMapView";
export interface ClosingData { summary: string; mind_map: MindMapData; topics: string[]; cards: { id: string; question: string; answer: string; ref: string | null }[] }
export const closeSessionFull = (sessionId: string) => apiJson<{ ok: boolean; closed: boolean; cards?: number }>(`/sessions/${sessionId}/close`, { method: "POST" });
export const getClosing = (sessionId: string) => apiJson<ClosingData>(`/sessions/${sessionId}/closing`);
export interface DueCard { id: string; question: string; ref: string | null }
export const getDueCards = (limit = 10) => apiJson<{ cards: DueCard[]; total: number }>(`/review/due?limit=${limit}`);
export const gradeCard = (cardId: string, answer: string) => apiJson<{ verdict: "wrong" | "partial" | "right"; feedback: string; expected: string; nextInDays: number }>("/review/grade", { method: "POST", body: JSON.stringify({ cardId, answer }) });
export interface NotebookEntry { id: string; kind: string; title: string; snippet: string; date: string; books: string[]; sessionId?: string; ref?: string }
export const getNotebook = (q = "", book = "", kind = "") => apiJson<{ items: NotebookEntry[] }>(`/notebook?q=${encodeURIComponent(q)}&book=${book}&kind=${kind}`);
export const addNote = (title: string, text: string, book?: string) => apiJson<{ id: string }>("/notebook/notes", { method: "POST", body: JSON.stringify({ title, text, book }) });
export const deleteNote = (id: string) => apiJson<{ ok: boolean }>(`/notebook/notes?id=${encodeURIComponent(id)}`, { method: "DELETE" });
export const addBookmark = (ref: string, versionId: string) => apiJson<{ ok: boolean }>("/notebook/bookmarks", { method: "POST", body: JSON.stringify({ ref, version_id: versionId }) });
export async function exportNotebook(id = "all"): Promise<void> {
  const res = await apiFetch(`/notebook/export?id=${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  await getPlatform().files.save(id === "all" ? "meu-caderno.pdf" : "item-do-caderno.pdf", await res.blob());
}
export interface SessionRow { id: string; mode: string; topic: string | null; started_at: string; ended_at: string | null }
export const getRecentSessions = (limit = 5) => apiJson<{ sessions: SessionRow[] }>(`/sessions?limit=${limit}`);

// ---- Plans and billing (Prompt 1.11) ----
export interface PlanInfo { id: "free" | "plus" | "premium"; name: string; price_month: number | string; price_year: number | string | null; limits: Record<string, number | null>; features: Record<string, boolean | string | number> }
export const getPlans = () => apiJson<{ plans: PlanInfo[]; provider: string }>("/plans");
export interface MySubscription {
  plan: "free" | "plus" | "premium";
  limits: Record<string, number | null>;
  features: Record<string, boolean | string | number>;
  usage: { text_messages_day: number; voice_minutes_day: number; illustrations_day: number; lessons_month: number; deepen_month: number };
  subscription: { plan: string; status: string; cycle: "month" | "year"; periodEnd: string | null; trialEnd: string | null; canceledAt: string | null; paidAccess: boolean } | null;
  trialEligible: boolean;
  provider: string;
}
export const getMySubscription = () => apiJson<MySubscription>("/billing/subscription");
export const startCheckout = (plan: "plus" | "premium", cycle: "month" | "year", method: "pix" | "card" | "boleto") => apiJson<{ checkoutUrl: string; trial: boolean; amount: number }>("/billing/checkout", { method: "POST", body: JSON.stringify({ plan, cycle, method }) });
export const cancelMySubscription = () => apiJson<{ ok: boolean }>("/billing/cancel", { method: "POST" });
export const simulatePayment = (ref: string, event: "PAYMENT_CONFIRMED" | "PAYMENT_OVERDUE" | "SUBSCRIPTION_DELETED") => apiJson<{ ok: boolean; result: string }>("/billing/simulate", { method: "POST", body: JSON.stringify({ ref, event }) });
export interface BillingAdmin { by_plan_status: { plan_id: string; status: string; n: number }[]; mrr_brl: number; canceled_30d: number; users: number; ai_cost_30d_brl: number; ai_cost_per_user: { user_id: string; cost: number; messages: number }[] }
export const getBillingAdmin = () => apiJson<BillingAdmin>("/admin/billing");

// ---- Analytics (client side events) and admin (Prompt 1.12) ----
export function trackEvent(event: "visual_opened" | "first_lesson_started", props: Record<string, string | number | boolean> = {}): void {
  void apiJson("/events", { method: "POST", body: JSON.stringify({ event, props }) }).catch(() => undefined);
}

export interface AdminWork { id: string; title: string; authors: string[]; kind: string; tradition: string; license: string; language: string; enabled: boolean; review_status: string; chunk_count: number }
export const adminWorks = () => apiJson<{ works: AdminWork[] }>("/admin/works");
export const adminSetWork = (id: string, enabled: boolean) => apiJson<{ ok: boolean }>("/admin/works", { method: "PATCH", body: JSON.stringify({ id, enabled }) });
export interface AdminFlag { flag_id: string; message_id: string; reason: string | null; status: "open" | "correct" | "incorrect"; created_at: string; question: string | null; answer: string; citations: unknown; reviewer_note: string | null; audit_sample: boolean }
export const adminFlags = (status = "open") => apiJson<{ flags: AdminFlag[] }>(`/admin/flags?status=${status}`);
export const adminReviewFlag = (id: string, status: "open" | "correct" | "incorrect", note: string) => apiJson<{ ok: boolean }>("/admin/flags", { method: "PATCH", body: JSON.stringify({ id, status, note }) });
export interface AdminUser { user_id: string; email: string; name: string | null; role: string; level: string | null; created_at: string; plan: string; sub_status: string | null; last_day: string | null; messages_30d: number }
export const adminUsers = (q = "") => apiJson<{ users: AdminUser[] }>(`/admin/users?q=${encodeURIComponent(q)}`);
export const adminPayments = (userId: string) => apiJson<{ payments: { at: string; provider: string; event_type: string; ref: string | null }[] }>(`/admin/users?payments=${userId}`);
export const adminSetRole = (userId: string, role: "student" | "reviewer") => apiJson<{ ok: boolean }>("/admin/users", { method: "PATCH", body: JSON.stringify({ userId, role }) });
export interface AdminMetrics { users: number; dau: number; mau: number; interview_completion: number | null; sessions_per_user_week: number; retention: { d1: number | null; d7: number | null; d30: number | null }; conversion_pct: number | null; voice_latency_ms: { median: number; p95: number } | null; answers_30d: number; flagged_rate_pct: number | null; flags_open: number; last_eval: { ran_at: string; summary: Record<string, number | string> } | null; events_7d: { event: string; n: number }[]; billing: BillingAdmin; errors_24h?: { route: string; code: string; n: number; last_hour: string }[]; llm?: { endpoints: { id: string; calls: number; ok: number; rate_limited: number; quota: number; auth: number; errors: number; avg_ms: number }[]; cooling: { id: string; seconds: number; reason: string }[] } }
export const adminMetrics = () => apiJson<AdminMetrics>("/admin/metrics");
export interface AdminSettings { plans: { id: string; name: string; price_month: number | string; price_year: number | string | null; limits: Record<string, number | null>; features: Record<string, boolean | string | number>; active: boolean }[]; sermonTypes: { id: string; name: string; definition: string; enabled: boolean }[]; prompts: { layer: string; version: number; active: boolean; created_at: string; content: string }[] }
export const adminSettings = () => apiJson<AdminSettings>("/admin/settings");
export const adminSaveSetting = (body: Record<string, unknown>) => apiJson<{ ok: boolean; version?: number }>("/admin/settings", { method: "PUT", body: JSON.stringify(body) });
export const adminAudit = () => apiJson<{ entries: { at: string; actor: string | null; action: string; target: string | null; details: unknown }[] }>("/admin/audit");

// ---- Plano Igreja (Prompt 2.2) ----
export interface ChurchClass { id: string; name: string; age_group: string; teacher_id: string; archived: boolean; invite_code: string | null; students: number; mine: boolean }
export interface MyChurch { id: string; name: string; role: "admin" | "teacher" | "student"; plan_id: string; status: "pending" | "active" | "suspended"; student_limit: number; students: number; teacher_code: string | null; classes: ChurchClass[] }
export interface ChurchLesson { id: string; title: string; ref: string | null; date: string; notes: string | null; class: string; church: string; church_id: string }
export interface ClassStats { members: number; enough: boolean; min: number; studied: number | null; topics: { topic: string; students: number }[] }
const churchJson = <T,>(path: string, init?: RequestInit) => apiJson<T>(`/church${path}`, init);
export const getMyChurches = () => churchJson<{ churches: MyChurch[] }>("");
export const createChurch = (name: string, plan: string, cnpj?: string) => churchJson<{ id: string }>("", { method: "POST", body: JSON.stringify({ name, plan, cnpj }) });
export const createClass = (churchId: string, name: string, ageGroup: string, teacherId?: string) => churchJson<{ id: string }>("/classes", { method: "POST", body: JSON.stringify({ churchId, name, ageGroup, teacherId }) });
export const joinChurch = (code: string) => churchJson<{ role: "student" | "teacher"; church: string; class?: string; church_id: string }>("/join", { method: "POST", body: JSON.stringify({ code }) });
export async function leaveChurch(churchId: string): Promise<void> { const r = await apiFetch("/church/leave", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ churchId }) }); if (!r.ok) throw new Error(`api_error_${r.status}`); }
export async function saveChurchSettings(churchId: string, lenses: string[], versionId: string | null): Promise<void> { const r = await apiFetch("/church/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ churchId, lenses, versionId }) }); if (!r.ok) throw new Error(`api_error_${r.status}`); }
export const getMyLessons = () => churchJson<{ lessons: ChurchLesson[] }>("/lessons");
export const getClassLessons = (classId: string) => churchJson<{ lessons: { id: string; title: string; ref: string | null; date: string; notes: string | null }[] }>(`/lessons?classId=${encodeURIComponent(classId)}`);
export const publishLesson = (classId: string, title: string, ref?: string, date?: string, notes?: string) => churchJson<{ id: string }>("/lessons", { method: "POST", body: JSON.stringify({ classId, title, ref, date, notes }) });
export async function deleteLesson(id: string): Promise<void> { const r = await apiFetch(`/church/lessons?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!r.ok) throw new Error(`api_error_${r.status}`); }
export const getClassStats = (classId: string, lessonId?: string) => churchJson<ClassStats>(`/stats?classId=${encodeURIComponent(classId)}${lessonId ? `&lessonId=${encodeURIComponent(lessonId)}` : ""}`);
export const startChurchCheckout = (churchId: string, cycle: "month" | "year", method: "pix" | "card" | "boleto") => churchJson<{ checkoutUrl: string; amount: number; plan: string }>("/checkout", { method: "POST", body: JSON.stringify({ churchId, cycle, method }) });

// ---- Aprofundar avançado (Prompt 2.3) ----
export interface MorphPt { pos: string; detail: string; text: string }
export interface IlWord { ref: string; position: number; surface: string; lemma: string | null; strong: string | null; translit: string | null; gloss: string | null; morph: string | null; morphPt: MorphPt | null; lang: "grc" | "heb" }
export const getInterlinear = (ref: string) => apiJson<{ ref: string; source: string; verses: { ref: string; words: IlWord[] }[] }>(`/study/interlinear/${encodeURIComponent(ref)}`);
export interface WordStudyData { strong: string; lemma: string | null; lang: "grc" | "heb"; occurrences: number; senses: { gloss: string; n: number }[]; entries: { source: string; definition: string }[]; sample: { ref: string; surface: string; gloss: string | null }[]; versions: string[]; renderings: { ref: string; texts: Record<string, string | null> }[]; source: string }
export const getWordStudy = (strong: string, versions?: string[]) => apiJson<WordStudyData>(`/study/word/${encodeURIComponent(strong)}${versions?.length ? `?versions=${versions.join(",")}` : ""}`);
export interface CompareData { ref: string; versions: string[]; verses: { ref: string; base: { version: string; text: string }; others: { version: string; text: string | null; segments: { text: string; changed: boolean }[] | null }[] }[] }
export const compareVersions = (ref: string, versions: string[]) => apiJson<CompareData>(`/study/compare?ref=${encodeURIComponent(ref)}&versions=${versions.join(",")}`);
export const explainVersions = (ref: string, versions: string[]) => apiJson<{ summary: string; points: { difference: string; reason: string }[]; source: string }>("/study/compare/explain", { method: "POST", body: JSON.stringify({ ref, versions }) });

// ---- Ensaio do sermão (spec 8.7.5) ----
export interface RehearsalPartTime { key: string; label: string; seconds: number | null; words: number | null; found: boolean }
export interface RehearsalMetrics {
  total_seconds: number; speaking_seconds: number; words: number; wpm: number; wpm_overall: number;
  pauses: { count: number; longest_seconds: number; total_seconds: number };
  crutches: { word: string; count: number; per_100_words: number; flagged: boolean }[];
  parts?: RehearsalPartTime[]; planned_minutes?: number | null;
}
export interface RehearsalFeedback {
  central_idea?: { stated_early: boolean; clarity: number; comment: string };
  transitions?: { score: number; comment: string };
  illustrations?: { used: string[]; comment: string };
  fidelity?: { score: number; comment: string; issues: string[] };
  strengths?: string[]; improvements?: { what: string; how: string }[];
}
export interface Rehearsal { id: string; created_at: string; duration_s: number; metrics: RehearsalMetrics; feedback: RehearsalFeedback; has_audio?: boolean; feedback_ok?: boolean; transcript?: string; analysis_ms?: number; audio_link?: string | null }
export const listRehearsals = (sessionId: string) => apiJson<{ items: Rehearsal[] }>(`/study/rehearsals?session_id=${encodeURIComponent(sessionId)}`);
export const getRehearsal = (id: string) => apiJson<Rehearsal>(`/study/rehearsals?id=${encodeURIComponent(id)}`);
export const deleteRehearsal = (id: string) => apiJson<{ ok: true }>(`/study/rehearsals?id=${encodeURIComponent(id)}`, { method: "DELETE" });
export async function analyzeRehearsal(sessionId: string, audio: Blob, keep: boolean): Promise<Rehearsal> {
  const form = new FormData();
  form.set("audio", audio, `rehearsal.${audio.type.includes("mp4") ? "m4a" : "webm"}`);
  form.set("session_id", sessionId);
  if (keep) form.set("keep", "1");
  const res = await apiFetch("/study/rehearsals", { method: "POST", body: form });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return res.json();
}

// ---- 3D model catalog (Prompt 2.6) ----
export interface CatalogModel { id: string; name: string; alt: string; theme: string; source: "code" | "upload"; size_bytes?: number | null }
export interface RemoteModel3D { id: string; name: string; alt: string; note: string; theme: string; refs: string[]; camera: [number, number, number]; hotspots: { id: string; label: string; text: string; refs: string[]; at: [number, number, number] }[]; license: string | null; sources: string[]; file_url: string | null; size_bytes: number | null; active?: boolean }
export const getModel3d = (id: string) => apiJson<{ model: RemoteModel3D }>(`/visuals/models?id=${encodeURIComponent(id)}`).then((r) => r.model);
export const adminModels3d = () => apiJson<{ models: RemoteModel3D[]; builtin: { id: string; name: string }[] }>("/visuals/models?admin=1");
export async function saveModel3d(meta: Record<string, unknown>, file?: File | null): Promise<{ ok: true; id: string }> {
  const form = new FormData();
  form.set("meta", JSON.stringify(meta));
  if (file) form.set("file", file, file.name);
  const res = await apiFetch("/visuals/models", { method: "POST", body: form });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return res.json();
}
export const deleteModel3d = (id: string) => apiJson<{ ok: true }>(`/visuals/models?id=${encodeURIComponent(id)}`, { method: "DELETE" });

// ---- Guided paths and study streak (Prompt 2.7) ----
export interface PathSummary { personal?: boolean; id: string; title: string; description: string; level: string; total: number; done: number; started: boolean; completed: boolean; next_day: { day: number; title: string } | null }
export interface PathDetail extends PathSummary {
  promise?: string | null; adjust?: string | null;
  weeks?: { week: number; theme: string; review: string; extra: "lesson_outline" | "sermon_outline" | "none" }[];
  days: { day: number; title: string; ref: string; goal: string; done: boolean; week?: number; kind?: "reading" | "review"; key_verse?: string; question?: string; action?: string; prayer?: string; visual?: string }[];
}
export interface PersonalPathInput { goal: "whole_bible" | "understand_book" | "intimacy" | "overcome" | "prepare" | "theology" | "know_jesus"; role: "student" | "ebd_teacher" | "theology_student" | "pastor" | "new_convert" | "seeking"; level: number; minutes: number; days: 14 | 30 | 60 }
export const createPersonalPath = (input: PersonalPathInput) => apiJson<{ ok: true; id: string; total: number; version: number }>("/study/paths/personal", { method: "POST", body: JSON.stringify(input) });
export interface StreakData { current: number; best: number; total_days: number; studied_today: boolean; new_milestones: string[] }
export const listPaths = () => apiJson<{ paths: PathSummary[] }>("/study/paths");
export const getPathDetail = (id: string) => apiJson<PathDetail>(`/study/paths/${encodeURIComponent(id)}`);
export const startPath = (pathId: string) => apiJson<{ ok: true }>("/study/paths/start", { method: "POST", body: JSON.stringify({ pathId }) });
export const completePathDay = (pathId: string, day: number) => apiJson<{ ok: true; done: number; total: number; completed: boolean; milestone: string | null }>("/study/paths/day", { method: "POST", body: JSON.stringify({ pathId, day }) });
export const getStreak = (ack = false) => apiJson<StreakData>(`/study/streak?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo")}${ack ? "&ack=1" : ""}`);

// ---- Referral (Prompt 2.7) ----
export interface ReferralStatus { code: string; pending: number; rewarded: number; days_earned: number; max_rewards: number; referred_by_pending: boolean; settled: { settled?: boolean; friend_days?: number; referrer_days?: number; days_needed?: number } }
export const getReferral = () => apiJson<ReferralStatus>("/study/referral");
export const claimReferral = (code: string) => apiJson<{ result: string }>("/study/referral/claim", { method: "POST", body: JSON.stringify({ code }) });

// ---- Notifications (spec 8.15) ----
export interface NotificationPrefs { enabled: boolean; hour: number; tz: string; lang: string; kinds: { review: boolean; path: boolean; lesson: boolean; trial: boolean }; devices: number; vapid_public_key: string | null }
export const getNotificationPrefs = () => apiJson<NotificationPrefs>("/study/notifications");
export const saveNotificationPrefs = (p: Partial<Pick<NotificationPrefs, "enabled" | "hour" | "tz" | "lang" | "kinds">>) => apiJson<{ ok: true }>("/study/notifications", { method: "PUT", body: JSON.stringify(p) });
export const registerPushDevice = (subscription: unknown, platform: "web" | "ios" | "android" = "web") => apiJson<{ ok: true }>("/study/notifications/subscribe", { method: "POST", body: JSON.stringify({ subscription, platform }) });

// ---- Immersive environments published from /admin (Prompt 3.4) ----
export interface EnvListItem { id: string; title: string; era: string; size_bytes: number; source: "code" | "upload" }
export interface EnvAdminRow { id: string; title: string; status: "draft" | "published"; size_bytes: number; reports: Record<string, { ok: boolean; bytes: number; triangles: number; images: { width: number | null; height: number | null }[]; problems: string[] }>; updated_at: string; data: unknown }
export const listEnvironments = () => apiJson<{ environments: EnvListItem[] }>("/study/environments").then((r) => r.environments);
export const getEnvironment = (id: string) => apiJson<{ package: unknown; source: string; status?: string }>(`/study/environments?id=${encodeURIComponent(id)}`);
export const adminEnvironments = () => apiJson<{ environments: EnvAdminRow[]; limits: { maxBytes: number; maxTriangles: number; maxTexture: number; maxImages: number } }>("/study/environments?admin=1");
export async function saveEnvironment(pkg: unknown, status: "draft" | "published", files: Record<string, File>): Promise<{ ok: true; id: string; size_bytes: number }> {
  const form = new FormData();
  form.set("meta", JSON.stringify({ package: pkg, status }));
  for (const [zone, f] of Object.entries(files)) form.set(`glb:${zone}`, f, f.name);
  const res = await apiFetch("/study/environments", { method: "POST", body: form });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return res.json();
}
export const deleteEnvironment = (id: string) => apiJson<{ ok: true }>(`/study/environments?id=${encodeURIComponent(id)}`, { method: "DELETE" });

// ---- Vida dos Personagens (módulo M18) ----
import type { Character as CharacterLife } from "@/lib/characters/schema";
export interface CharacterSummary { id: string; name: string; title: string; tier: 1 | 2 | 3; era: CharacterLife["era"] | null; color: string; chapters: number; period: string | null; born: string | null; died: string | null }
export interface GraphEntity { entity: { id: string; name_en: string; name_pt: string | null; aliases: string[] | null; description: string | null; period: string | null; refs: string[] | null }; relations: { relation: string; direction: string; id: string; kind: string; name_en: string; name_pt: string | null }[] }
export type CharacterDetail = { kind: "curated"; character: CharacterLife; graph: GraphEntity | null } | { kind: "card"; id: string; color: string; graph: GraphEntity };
export const listCharacters = (o: { q?: string; era?: string; page?: number } = {}) =>
  apiJson<{ total: number; page: number; pageSize: number; characters: CharacterSummary[] }>(`/study/characters?${new URLSearchParams({ q: o.q ?? "", ...(o.era ? { era: o.era } : {}), page: String(o.page ?? 0) })}`);
export const getCharacter = (id: string) => apiJson<CharacterDetail>(`/study/characters/${encodeURIComponent(id)}`);

// ---- Flávio Josefo (módulo M20) ----
export type JosephusWork = "ant" | "war" | "life" | "apion";
export interface JosephusKey { cite: string; why: string; ref?: string }
export interface JosephusBook { book: number; title: string; span: string; summary: string; key: JosephusKey[]; chapters: { chapter: number; title: string; sections: number; translated: number }[] }
export interface JosephusToc { bio: { name: string; hebrew: string; years: string; lines: string[]; note: string }; works: { key: JosephusWork; title: string; cite: string; books: JosephusBook[] }[] }
export interface JosephusChapter { work: JosephusWork; book: number; chapter: number; title: string; titleEn: string; info: { title: string; span: string; summary: string } | null; sections: { n: number; text: string; text_pt: string | null }[]; prev: { work: JosephusWork; book: number; chapter: number; label: string } | null; next: { work: JosephusWork; book: number; chapter: number; label: string } | null; parallels: { n: number; cite: string; refs: string[] }[]; controversies: { n: number; cite: string; title: string; text: string }[]; credit: string }
export const getJosephus = () => apiJson<JosephusToc>("/study/josephus");
export const getJosephusChapter = (w: JosephusWork, b: number, c: number) => apiJson<JosephusChapter>(`/study/josephus/${w}/${b}/${c}`);

export interface FamilyTreeData { focus: string; nodes: { id: string; name: string; period: string | null; gen: number }[]; edges: { parent: string; child: string; refs: string[] }[]; partners: { a: string; b: string; refs: string[] }[]; siblings: { id: string; refs: string[] }[]; truncated: boolean }
export const getFamilyTree = (id: string) => apiJson<FamilyTreeData>(`/study/characters/${encodeURIComponent(id)}/tree`);

// ---- Livros dos historiadores (módulo M21) ----
export interface HistBook { id: string; author: string; title: string; edition: string; note: string; units: number; translated: number }
export interface HistUnitRef { ord: number; part: string; label: string; title: string; translated: boolean }
export interface HistUnit { ord: number; part: string; label: string; title: string; titleEn: string; text: string; text_pt: string | null }
export const listHistBooks = () => apiJson<{ works: HistBook[] }>("/study/historians");
export const getHistToc = (work: string) => apiJson<{ work: Omit<HistBook, "units" | "translated">; units: HistUnitRef[] }>(`/study/historians/${work}`);
export const getHistUnit = (work: string, ord: number) => apiJson<{ work: Omit<HistBook, "units" | "translated">; unit: HistUnit; prev: { ord: number; label: string } | null; next: { ord: number; label: string } | null }>(`/study/historians/${work}/${ord}`);

// ---- Bible reader (spec 8.24, M24) ----
export interface ReaderState { version_id: string; compare_version_id: string | null; last_ref: string | null; font_scale: number; chosen: boolean }
export const getReaderState = () => apiJson<ReaderState>("/reader/state");
export const saveReaderState = (s: { version_id?: string; compare_version_id?: string | null; last_ref?: string; font_scale?: number }) => apiJson<{ ok: boolean }>("/reader/state", { method: "PUT", body: JSON.stringify(s) });

export const getBookReads = (book: string) => apiJson<{ refs: string[] }>(`/reader/reads?book=${book}`);
export const getReadProgress = () => apiJson<{ books: Record<string, number>; total: number }>("/reader/reads?progress=1");
export const markRead = (b: { refs?: string[]; chapters?: string[] }) => apiJson<{ ok: boolean; marked: number }>("/reader/reads", { method: "POST", body: JSON.stringify(b) });
export const unmarkRead = (b: { refs?: string[]; chapter?: string }) => apiJson<{ ok: boolean }>(`/reader/reads?${b.chapter ? `chapter=${b.chapter}` : `refs=${(b.refs ?? []).join(",")}`}`, { method: "DELETE" });

export interface PlanStatus { today: number; total: number; done: number; behind: number; finished: boolean; nextDay: number | null; percent: number }
export interface CatalogPlanInfo { key: string; name: string; description: string; days: number }
export interface MyPlan { id: string; key: string; name: string; start_date: string; paused: boolean; status: PlanStatus }
export interface PlanDetail extends MyPlan { schedule: { day: number; chapters: string[] }[]; done_days: number[] }
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const getReadingPlans = () => apiJson<{ catalog: CatalogPlanInfo[]; mine: MyPlan[] }>(`/reader/plans?today=${localDay()}`);
export const getReadingPlan = (id: string) => apiJson<{ plan: PlanDetail }>(`/reader/plans?id=${id}&today=${localDay()}`);
export const startReadingPlan = (b: { key: string; start_date?: string; name?: string; custom?: { from: string; to: string; days: number } }) => apiJson<{ id: string }>("/reader/plans", { method: "POST", body: JSON.stringify({ start_date: localDay(), ...b }) });
export const setPlanDay = (id: string, day: number, done: boolean) => apiJson<{ ok: boolean }>("/reader/plans", { method: "PATCH", body: JSON.stringify({ id, day, done }) });
export const pausePlan = (id: string, paused: boolean) => apiJson<{ ok: boolean }>("/reader/plans", { method: "PATCH", body: JSON.stringify({ id, paused }) });
export const deleteReadingPlan = (id: string) => apiJson<{ ok: boolean }>(`/reader/plans?id=${id}`, { method: "DELETE" });

export type NoteColor = "yellow" | "green" | "blue" | "pink" | "orange";
export interface VerseNote { id: string; version_id: string; ref_start: string; ref_end: string; book_code: string; chapter: number; text: string; context: string | null; tags: string[]; color: NoteColor | null; created_at: string; updated_at: string }
export interface NoteFilters { book?: string; chapter?: number; ref?: string; context?: string; tag?: string; from?: string; to?: string; q?: string; order?: "date" | "bible" }
export const getVerseNotes = (f: NoteFilters = {}) => apiJson<{ notes: VerseNote[]; contexts: string[]; tags: string[]; books: Record<string, number> }>(`/reader/notes?${new URLSearchParams(Object.entries(f).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]))}`);
export const addVerseNote = (n: { version_id: string; ref_start: string; ref_end?: string; text: string; context?: string | null; tags?: string[]; color?: NoteColor | null }) => apiJson<{ note: VerseNote }>("/reader/notes", { method: "POST", body: JSON.stringify(n) });
export const updateVerseNote = (id: string, n: { text?: string; context?: string | null; tags?: string[]; color?: NoteColor | null }) => apiJson<{ note: VerseNote }>("/reader/notes", { method: "PATCH", body: JSON.stringify({ id, ...n }) });
export const deleteVerseNote = (id: string) => apiJson<{ ok: boolean }>(`/reader/notes?id=${id}`, { method: "DELETE" });

export interface VerseHelp {
  version: string; refs: string[]; verses: { ref: string; text: string }[];
  entities: { id: string; name: string; en: string; kind: "person" | "place"; entry: { title: string; work_id: string; source: string; snippet: string } | null; refs: number }[];
  words: { surface: string; translit: string | null; strong: string | null; gloss: string | null; meaning: string | null; ref: string }[];
  related: string[]; sources: { work_id: string; label: string }[];
}
export const getVerseHelp = (version: string, ref: string, to?: string) => apiJson<VerseHelp>(`/reader/help?version=${version}&ref=${ref}${to && to !== ref ? `&to=${to}` : ""}`);
export const explainVerses = (b: { version_id: string; ref_start: string; ref_end?: string; locale?: Lang; refresh?: boolean }) => apiJson<{ text: string; citations: { work_id: string; label: string }[]; cached: boolean }>("/reader/help", { method: "POST", body: JSON.stringify(b) });

// ---- Systematic Theology (M25, spec 8.25) ----
export interface TheologyTopicRef { id: string; subject_id: string; group: string; parent_id: string | null; name: string; min_level: number }
export interface TheologySubjectSummary { id: string; name: string; summary: string; min_level: number; topics: number; done: number }
export interface TheologyGroup { id: string; name: string; subjects: TheologySubjectSummary[] }
export interface TheologySubject {
  id: string; group: string; name: string; summary: string; min_level: number; prerequisites: { id: string; name: string }[];
  topics: { id: string; name: string; min_level: number; done: boolean; subtopics: { id: string; name: string }[] }[];
  next_topic: string | null; done: number; total: number;
}
export interface TheologyTopic extends TheologyTopicRef {
  subject: { id: string; name: string }; verses: string[]; keywords: string[];
  subtopics: { id: string; name: string; verses: string[] }[]; related: TheologyTopicRef[]; siblings: { id: string; name: string }[];
  library_passages: number; done: boolean;
}
const tlang = () => `lang=${encodeURIComponent(getLanguage())}`;
export const getTheologyOverview = () => apiJson<{ groups: TheologyGroup[] }>(`/study/theology?${tlang()}`);
export const getTheologySubject = (id: string) => apiJson<TheologySubject>(`/study/theology/subject/${encodeURIComponent(id)}?${tlang()}`);
export const getTheologyTopic = (id: string) => apiJson<TheologyTopic>(`/study/theology/topic/${encodeURIComponent(id)}?${tlang()}`);
export const searchTheology = (q: string) => apiJson<{ results: TheologyTopicRef[] }>(`/study/theology/search?q=${encodeURIComponent(q)}&${tlang()}`);
export const getTheologyForVerse = (ref: string) => apiJson<{ topics: TheologyTopicRef[] }>(`/study/theology/verse/${encodeURIComponent(ref)}?${tlang()}`);
export const setTheologyProgress = (topicId: string, done: boolean) => apiJson<{ ok: true; done: number; total: number; completed: boolean }>("/study/theology/progress", { method: "POST", body: JSON.stringify({ topicId, done }) });
export interface TheologyPassage { id: string; work_id: string; title: string; language: string; snippet: string; translated: boolean }
export interface TheologyPassageText { translation_failed?: boolean; id: string; work_id: string; title: string; language: string; original: string; text: string; translated: boolean; from_language: string | null }
export const getTheologyPassages = (topicId: string) => apiJson<{ passages: TheologyPassage[] }>(`/study/theology/passages/${encodeURIComponent(topicId)}?${tlang()}`);
export const translateTheologyPassage = (chunkId: string, version: string) => apiJson<TheologyPassageText>(`/study/theology/translate?${tlang()}`, { method: "POST", body: JSON.stringify({ chunkId, version }) });
export const getTheologyGlossary = () => apiJson<{ terms: { concept: string; term: string; definition: string | null }[] }>(`/study/theology/glossary?${tlang()}`);
export interface TheologyCoverage {
  topics: { id: string; subject_id: string; group: string; name: string; passages: number; works: number; avg_score: number; status: "ok" | "thin" | "empty" }[];
  subjects: { id: string; group: string; name: string; topics: number; ok: number; thin: number; empty: number }[];
  totals: { topics: number; ok: number; thin: number; empty: number; passages: number };
  review: { chunk_id: string; topic_id: string; topic: string; score: number; title: string; excerpt: string }[];
}
export interface VerifyRow { week: string; mode: string; lang: string; total: number; exact: number; paraphrase: number; corrected: number; removed: number }
export const getVerifyRates = () => apiJson<{ rows: VerifyRow[] }>("/admin/library?view=verify");
export const getTheologyCoverage = (topic?: string) => apiJson<TheologyCoverage>(`/admin/library?view=theology${topic ? `&topic=${encodeURIComponent(topic)}` : ""}`);
export const decideTheologyPassage = (chunkId: string, topicId: string, action: "approve" | "reject") => apiJson<{ ok: true }>("/admin/library", { method: "POST", body: JSON.stringify({ chunkId, topicId, action }) });
export interface TheologyQuiz { questions: { question: string; answer: string; ref?: string }[]; added: number }
export const getTheologyQuiz = (topicId: string, level: "beginner" | "intermediate" | "advanced" | "ministerial", addCards = false, version?: string) =>
  apiJson<TheologyQuiz>(`/study/theology/quiz?${tlang()}`, { method: "POST", body: JSON.stringify({ topicId, level, addCards, ...(version ? { version } : {}) }) });

// ---- Bible atlas ----
export interface AtlasPlaceInfo { id: string; en: string; pt: string | null; t: string; lon: number; lat: number; d: string; r: string[]; n: number }
export const getAtlasNote = (id: string) => apiJson<{ id: string; note: string | null; noteLang: string; noteCredit: string | null }>(`/study/atlas/${encodeURIComponent(id)}`);
export const getAtlas = () => apiJson<{ places: AtlasPlaceInfo[]; credits: string }>("/study/atlas");

// Rádio do Filipe (Prompt 4.4)
export interface RadioPrefs { enabled: boolean; minutes: 5 | 10 | 15; music: boolean; tz: string; lang: string; version_id: string | null; voice_commands: boolean; name: string | null }
export interface RadioChapter { kind: string; title: string; start_s: number }
export interface RadioEpisodeMeta { id: string; day: string; minutes: number; status: "queued" | "scripting" | "voicing" | "ready" | "failed"; title: string | null; chapters: RadioChapter[] | null; duration_s: number | null; bytes: number | null; error?: string | null }
export interface RadioPiece { idx: number; kind: string; ref: string | null; text: string; start_s: number | null }
export const getRadio = () => apiJson<{ prefs: RadioPrefs | null; today: RadioEpisodeMeta | null; episodes: RadioEpisodeMeta[] }>("/study/radio");
export const putRadio = (p: Partial<RadioPrefs>) => apiJson<{ prefs: RadioPrefs }>("/study/radio", { method: "PUT", body: JSON.stringify(p) });
export const generateRadio = () => apiJson<{ status: RadioEpisodeMeta["status"]; error: string | null; progress: { done: number | null; total: number | null }; episodeId: string | null }>("/study/radio/generate", { method: "POST", body: "{}" });
export const getRadioEpisode = (id: string) => apiJson<RadioEpisodeMeta & { pieces: RadioPiece[] }>(`/study/radio/episode/${encodeURIComponent(id)}`);
/** The MP3 as a blob (the audio route needs the login header, which an <audio src> cannot send; a blob also plays with the screen locked and is kept by the service worker for offline use). */
export async function fetchRadioAudio(id: string): Promise<Blob> {
  const res = await apiFetch(`/study/radio/audio/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`api_error_${res.status}`);
  return res.blob();
}
export const explainRadio = (episodeId: string, piece: number) => apiJson<{ text: string }>("/study/radio/explain", { method: "POST", body: JSON.stringify({ episodeId, piece }) });
export const createRadioFeed = (rotate = false) => apiJson<{ url: string }>("/study/radio/feed", { method: "POST", body: JSON.stringify({ rotate }) });
export const revokeRadioFeed = () => apiJson<{ ok: boolean }>("/study/radio/feed", { method: "DELETE" });

// Filipe Kids (Prompt 4.6): off until the owner turns it on (KIDS_ENABLED)
export interface KidsProfile { id: string; nickname: string; age_band: "3-5" | "6-8" | "9-11" }
export interface KidsItem { id: string; kind: "story" | "lesson"; title: string; bedtime: boolean; has_audio: boolean; blurb?: string | null; status?: "draft" | "reviewed" | "published" }
export interface KidsBody { paragraphs: string[]; central_truth: string; verse_ref: string; verse_rhyme: string; choices: { question: string; options: { text: string; reply: string }[] }[]; activity: { kind: string; title: string; steps: string[]; materials: string[] }; prayer?: string; source_ref: string }
export const kidsStatus = () => apiJson<{ enabled: boolean }>("/study/kids/status");
export const getKids = () => apiJson<{ enabled: boolean; consent_version: string; guardian: { daily_limit_min: number; locked_until: string | null } | null; profiles: KidsProfile[]; max_profiles: number }>("/study/kids");
export const kidsSetup = (pin: string, version: string, tz: string) => apiJson<{ ok: boolean }>("/study/kids/setup", { method: "POST", body: JSON.stringify({ pin, consent: true, version, tz }) });
export const kidsAddProfile = (nickname: string, band: string, pin: string) => apiJson<{ profile: KidsProfile }>("/study/kids/profiles", { method: "POST", body: JSON.stringify({ nickname, band, pin }) });
export const kidsRemoveProfile = (id: string, pin: string) => apiJson<{ ok: boolean }>(`/study/kids/profiles/${encodeURIComponent(id)}`, { method: "DELETE", body: JSON.stringify({ pin }) });
export const kidsSetLimit = (pin: string, daily_limit_min: number) => apiJson<{ ok: boolean }>("/study/kids/settings", { method: "POST", body: JSON.stringify({ pin, daily_limit_min }) });
export const kidsUnlock = (pin: string, profileId: string) => apiJson<{ token: string; profile: KidsProfile; minutes_left: number }>("/study/kids/unlock", { method: "POST", body: JSON.stringify({ pin, profileId }) });
export const kidsExit = (pin: string) => apiJson<{ ok: boolean }>("/study/kids/exit", { method: "POST", body: JSON.stringify({ pin }) });
export const kidsEraseAll = (pin: string) => apiJson<{ ok: boolean }>("/study/kids/all", { method: "DELETE", body: JSON.stringify({ pin }) });
export const kidsReport = (id: string) => apiJson<{ profile: KidsProfile; heard: { day: string; title: string; kind: string; completed: boolean; seconds: number; dinner_question: string | null }[]; verses: { ref: string; learned_at: string }[]; week: { day: string; minutes: number }[] }>(`/study/kids/report/${encodeURIComponent(id)}`);
const kidsHeaders = (token: string) => ({ "X-Kids-Token": token });
export const kidsHome = (token: string) => apiJson<{ profile: KidsProfile; minutes_left: number; stories: KidsItem[]; lessons: KidsItem[]; bedtime: KidsItem[] }>(`/study/kids/home?lang=${getLanguage()}`, { headers: kidsHeaders(token) });
export const kidsContent = (token: string, id: string) => apiJson<{ id: string; kind: string; title: string; bedtime: boolean; review_status?: string; body: KidsBody }>(`/study/kids/content/${encodeURIComponent(id)}`, { headers: kidsHeaders(token) });
export async function kidsAudio(token: string, id: string): Promise<Blob | null> { const r = await apiFetch(`/study/kids/audio/${encodeURIComponent(id)}`, { headers: kidsHeaders(token) }); return r.ok ? r.blob() : null; }
export const kidsProgress = (token: string, p: { contentId: string | null; seconds: number; completed?: boolean; verse?: string }) => apiJson<{ minutes_left: number }>("/study/kids/progress", { method: "POST", headers: kidsHeaders(token), body: JSON.stringify(p) });
export interface KidsAdminItem { id: string; kind: string; band: string; lang: string; title: string; status: "draft" | "reviewed" | "published"; educator_by: string | null; theology_by: string | null; has_audio: boolean; issues: string[]; body: KidsBody & { dinner_question: string; adaptation_note?: string } }
export const kidsAdminList = (status?: string) => apiJson<{ items: KidsAdminItem[] }>(`/study/kids/admin${status ? `?status=${status}` : ""}`);
export const kidsAdminGenerate = (p: { band: string; kind: string; topic: string; ref: string; bedtime?: boolean }) => apiJson<{ id: string | null; title: string; issues: string[] }>("/study/kids/admin/generate", { method: "POST", body: JSON.stringify(p) });
export const kidsAdminApprove = (id: string, role: "educator" | "theology") => apiJson<{ ok: boolean; status: string }>("/study/kids/admin/approve", { method: "POST", body: JSON.stringify({ id, role }) });
export const kidsAdminPublish = (id: string) => apiJson<{ ok: boolean }>("/study/kids/admin/publish", { method: "POST", body: JSON.stringify({ id }) });
export const kidsAdminSave = (id: string, title: string, body: KidsAdminItem["body"]) => apiJson<{ ok: boolean }>(`/study/kids/admin/content/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ title, body }) });

// Systematic Theology: the written explanation of a topic (read without the teacher)
export interface TheologyExplain { intro: string; sections: { heading: string; body: string; refs: string[] }[]; views: { label: string; text: string }[]; key_points: string[] }
export const getTheologyExplain = (id: string) => apiJson<{ article: TheologyExplain | null; verses: { ref: string; text: string }[]; passages: { id: string; title: string; text: string }[] }>(`/study/theology/explain/${encodeURIComponent(id)}?${tlang()}`);
export const writeTheologyExplain = (topicId: string) => apiJson<{ article: TheologyExplain }>(`/study/theology/explain?${tlang()}`, { method: "POST", body: JSON.stringify({ topicId }) });
