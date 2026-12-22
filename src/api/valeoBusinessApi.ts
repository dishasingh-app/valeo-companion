// Valeo Business API: types and a small client for the Valeo Companion phone app.
//
// Drop this file into the app (suggested: src/api/valeoBusinessApi.ts). It has no dependencies:
// it uses fetch, and it reuses the app's own HealthSample type for uploads.
// The contract it implements: docs/phone-app/API_CONTRACT.md in the valeo-business repo.
//
// Copied from priyanshupriyamvaleo/valeo-business (docs/phone-app/valeoBusinessApi.ts).
// Local changes, keep them when re-copying: a request timeout (Render's free plan
// takes about a minute to wake), and endSession().

import type { HealthSample } from '../devices';

// ---------------------------------------------------------------- shared

export type Status = 'good' | 'watch' | 'low' | 'none'; // none = not measured / no data
export type DataSource = 'device' | 'simulated';

export interface ApiErrorBody {
  error: { code: string; message: string };
}

export class ValeoApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

// ---------------------------------------------------------------- session and member

export interface Profile {
  firstName?: string; // 1-40 chars
  lastName?: string;
  dob?: string; // YYYY-MM-DD, age 16-100
  sex?: 'male' | 'female';
  heightCm?: number; // 120-230
  weightKg?: number; // 35-250
}

export interface Member {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  employer: string;
  employerFull: string;
  dob: string;
  age: number;
  sex: string;
  heightCm: number | null;
  weightKg: number | null;
  initials: string;
}

export interface SessionResponse {
  token: string;
  member: Member;
}

export interface MeResponse {
  member: Member;
  dataSource: DataSource;
  onboarding: {
    wearables: boolean;
    faceScan: boolean;
    questionnaire: boolean;
    twin: boolean;
    complete: boolean;
    nights: number; // days with data on the server
  };
  device: {
    name: string;
    status: string;
    battery: number | null;
    lastSyncAt: string | null;
  } | null;
}

// ---------------------------------------------------------------- watch

export interface ConnectRequest {
  deviceId?: string; // the watch's Bluetooth MAC (DiscoveredDevice.id)
  name?: string; // shown in the app, e.g. "Valeo Watch"
  battery?: number; // 0-100
}

export interface ConnectResponse {
  item: {
    id: 'qc-wireless';
    name: string;
    status: 'connected';
    deviceId: string | null;
    battery: number | null;
  };
}

/** QcTodaySummary from NativeQcWireless.getTodaySummary(), sent as is. */
export interface WatchTotals {
  totalSteps?: number;
  runningSteps?: number;
  calorie?: number;
  walkDistance?: number;
  sportDuration?: number;
  sleepDuration?: number;
}

export interface UploadRequest {
  samples: HealthSample[]; // what provider.getSamples() returned, any types mixed, at most 5,000 per request
  totals?: WatchTotals;
  battery?: number;
}

export interface UploadResponse {
  stored: number;
  skipped: number;
  problems: string[]; // up to 20, e.g. "samples[3]: heartRate value 400 outside 25–250"
  days: string[]; // YYYY-MM-DD days rebuilt on the server
  live: Live;
}

export interface LiveRequest {
  heartRate?: number; // bpm, 25-250 (e.g. from native.measure('heartRate'))
  stepsToday?: number; // the watch's running total (getTodaySummary().totalSteps)
  stress?: number; // 0-100
  spo2?: number; // %, 70-100
  at?: string; // ISO time of the reading; defaults to now
  battery?: number;
}

export interface Live {
  at: string;
  heartRate: { bpm: number; at: string } | null; // latest awake reading today
  stepsToday: number;
  stepsByHour: number[]; // index = hour of day, up to now
  activeMinutesToday: number;
  hardMinutesToday: number; // heart rate 120+
  recent: {
    minutes: number;
    steps: number;
    peakHeartRate: number | null;
    lastActiveAt: string | null;
  }; // last 60 min
  heartSeries: { labels: string[]; values: number[] }; // last 2 h, 5-min buckets, "HH:MM"
  stressNow: number | null;
  stressToday: number | null;
}

export interface LiveResponse {
  live: Live;
  scores: Scores;
  insight: Insight;
  signals: string[];
}

// ---------------------------------------------------------------- today

export interface Score {
  value: number | null; // 0-100; null = not enough data (e.g. no sleep recorded)
  label: 'Recovery' | 'Sleep' | 'Activity';
  headline: string;
  story: string;
  status: Status;
  statusLabel: string; // "On track" | "Watch" | "Low" | "No data"
  basis?: 'today'; // present for real-watch members: computed from current data, changes through the day
}

export interface Scores {
  recovery: Score;
  sleep: Score;
  activity: Score;
}

export type FocusCard =
  | {
      id: string; // "heart_now" | "resting_hr" | "hrv" | "deep_sleep" | "sleep_duration" | "steps" | "wakeups"
      kind: 'marker';
      name: string;
      value: number;
      display: string;
      unit: string;
      range: [number, number]; // the member's usual range: draw it as the green middle band
      rangeLabel: string;
      status: Status;
      statusLabel: string;
      sub: string;
      ask: string; // send to chat when tapped
    }
  | {
      id: 'sleep' | 'activity';
      kind: 'score';
      name: string;
      value: number | null;
      status: Status;
      statusLabel: string;
      sub: string;
      color: string;
      ask: string;
    };

/** Same fields as the app's DayStep, plus why / doneLabel / next. */
export interface PlanStep {
  id: string;
  time: string; // "HH:MM"
  title: string;
  detail: string;
  icon: string; // sun, walk, lungs, cup, flame, spark, meal, moon (see ANDROID_NOTES.md for the app's icon set)
  tint: string;
  why: string;
  done: boolean;
  doneAt: string | null;
  doneLabel: string | null; // "Done at 09:24" | "Step goal reached" | "Logged by your watch"
  loggable: boolean;
  progress?: number; // 0-1, walk step only
  next?: boolean; // the step to highlight now
}

export interface Protocol {
  id: string;
  name: string; // "Deep Sleep Reset" | "Earlier Nights" | "Stress Less" | "Move More" | "Healthy Weight" | "Stay Strong"
  weeks: number;
  goal: string | null;
  why: string;
  day: number;
  label: string; // "Earlier Nights · Day 1"
}

export interface Insight {
  id: string; // just_moved | today_so_far | rhr_high | hrv_low | deep_low | short_sleep | steps_low | wakeups_high | hrv_up | steps_up | steady
  metric: string;
  tone: Status;
  icon: string;
  tint: string;
  title: string;
  sub: string;
  badge: string;
  days: string[]; // x-axis labels
  values: (number | null)[]; // null = no reading that day
  range: [number, number]; // usual band ([0, 0] = none)
  unit: string;
  kind: 'line' | 'bars';
  body: string;
  ask: string; // the "Ask why" question for chat
  recommend: 'coach' | 'cardiac' | 'vitamins' | 'full_body';
  basis?: 'live';
}

export interface Facts {
  hrv: number | null;
  hrvUsual: number | null;
  rhr: number | null;
  rhrRange: [number, number] | null;
  asleepMin: number | null;
  asleep: string | null;
  deep: number | null;
  deepUsual: number | null;
  wakeups: number | null;
  spo2: number | null;
  stepsToday: number;
  stepsAvg: number | null;
  activeWeek: number;
  activeToday: number | null;
}

export interface Today {
  date: string;
  dateLabel: string;
  streak: number;
  protocol: Protocol;
  scores: Scores;
  focus: FocusCard[];
  plan: PlanStep[];
  insight: Insight;
  signals: string[];
  facts: Facts;
  live: Live | null;
  dataSource: DataSource;
  simulated: boolean;
}

// ---------------------------------------------------------------- onboarding and BioTwin

export interface Question {
  id: string; // goal, workday, exercise, sleep, bedtime, stress, caffeine, alcohol, diet, conditions
  title: string;
  hint?: string;
  options: string[];
  multi: boolean;
  evidence?: {
    kind: 'bars' | 'dots';
    label: string;
    value: string;
    values?: (number | null)[];
    counts?: number[];
    days: string[];
  } | null;
}

export interface Questionnaire {
  version: string;
  questions: Question[];
  answers: Record<string, string[]>;
  noneOption: string;
}

export interface FaceScanRequest {
  heartRate: number; // 40-180
  respiratoryRate?: number;
  quality?: number; // 0-1
  method: 'camera' | 'sample';
}

export interface TwinSystem {
  id: string;
  name: string;
  icon: string;
  tint: string;
  score: number;
  status: Status;
  statusLabel: string;
}

export interface Twin {
  id: number;
  modelVersion: string;
  bioAge: number;
  chronoAge: number;
  yearsYounger: number;
  paceOfAging: number;
  score: number;
  accuracy: number;
  systemsModelled: number;
  nights: number;
  systems: TwinSystem[];
  protocol: Omit<Protocol, 'day' | 'label'> | null;
  createdAt: string;
  syncedAt: string;
  simulated: boolean;
}

export interface ValeoItem {
  id: string;
  type: string;
  icon: string;
  tone: string;
  kicker: string;
  title: string;
  detail: string;
  price?: number;
  priceLabel: string;
  cta: string;
  url: string; // a real feelvaleo.com page: open it in the browser
  why?: string;
}

export interface SystemDetail extends TwinSystem {
  summary: string;
  trend: {
    label: string;
    unit: string;
    labels: string[];
    values: (number | null)[];
    range: [number, number];
  };
  drivers: { label: string; value: string; status: Status; note: string }[]; // value "Not measured" when the watch can't
  helps: string[];
  ask: string;
  valeo: ValeoItem;
}

// ---------------------------------------------------------------- chat

export interface Chart {
  metric: string;
  label: string;
  unit: string;
  kind: 'line' | 'bars';
  unitShort: string;
  days: string[];
  dates: string[];
  values: (number | null)[];
  baseline: [number, number];
  baselineMean: number;
  change: string | null;
  changeTone: 'orange' | 'teal';
  per: string;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  createdAt: string;
  text: string;
  channel: 'text' | 'voice';
  kind?: 'ANSWER' | 'DECLINED';
  followUps?: string[];
  grounding?: string | null;
  recommendations?: ValeoItem[];
  chart?: Chart | null;
  source?: {
    mode: 'bedrock' | 'offline' | 'safety' | 'consent';
    model?: string;
    reason?: string;
  };
}

export interface SendMessageResponse {
  message: ChatMessage;
  userMessageId: number;
  source: ChatMessage['source'];
}

// ---------------------------------------------------------------- client

/**
 * baseUrl: http://localhost:5050 (debug, with adb reverse) or the deployed https URL.
 * demoKey: the deployed server's DEMO_ACCESS_KEY, needed only to create a session. Leave it out locally.
 */
export function createValeoApi(
  baseUrl: string,
  getToken: () => string | null,
  demoKey?: string,
  timeoutMs = 90_000,
) {
  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const token = getToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/api${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(demoKey && path === '/session' && method === 'POST'
            ? { 'X-Demo-Key': demoKey }
            : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (e) {
      const aborted = (e as Error).name === 'AbortError';
      throw new ValeoApiError(
        0,
        aborted ? 'TIMEOUT' : 'NETWORK',
        aborted
          ? 'The Valeo server took too long to answer.'
          : 'Could not reach the Valeo server.',
      );
    } finally {
      clearTimeout(timer);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const e = (data as ApiErrorBody | null)?.error;
      throw new ValeoApiError(
        res.status,
        e?.code ?? 'HTTP_' + res.status,
        e?.message ?? res.statusText,
      );
    }
    return data as T;
  }

  return {
    health: () =>
      request<{
        ok: boolean;
        app: string;
        version: string;
        demoKeyRequired: boolean;
      }>('GET', '/health'),

    // session (store the token; send it on every other call)
    createSession: (profile?: Profile) =>
      request<SessionResponse>('POST', '/session', {
        dataSource: 'device',
        profile,
      }),
    endSession: () => request<unknown>('DELETE', '/session'),
    me: () => request<MeResponse>('GET', '/me'),
    updateMe: (
      p: Pick<Profile, 'firstName' | 'lastName' | 'heightCm' | 'weightKg'> & {
        email?: string;
      },
    ) => request<{ member: Member }>('PATCH', '/me', p),

    // watch
    connectWatch: (req: ConnectRequest) =>
      request<ConnectResponse>('POST', '/wearables/qc-wireless/connect', req),
    uploadSamples: (req: UploadRequest) =>
      request<UploadResponse>('POST', '/wearables/qc-wireless/samples', req),
    sendLive: (req: LiveRequest) =>
      request<LiveResponse>('POST', '/wearables/qc-wireless/live', req),

    // onboarding and BioTwin
    questionnaire: () => request<Questionnaire>('GET', '/questionnaire'),
    saveAnswers: (answers: Record<string, string[]>) =>
      request<{ ok: true; version: string }>(
        'POST',
        '/questionnaire/responses',
        { answers },
      ),
    saveFaceScan: (req: FaceScanRequest) =>
      request<{ scan: unknown }>('POST', '/face-scan', req),
    buildTwin: () => request<{ twin: Twin }>('POST', '/twin/build', {}),
    twin: () => request<Twin>('GET', '/twin'),
    system: (id: string) => request<SystemDetail>('GET', `/twin/systems/${id}`),

    // today
    today: () => request<Today>('GET', '/today'),
    completeStep: (stepId: string) =>
      request<{ plan: PlanStep[]; streak: number }>(
        'POST',
        `/today/plan/${stepId}/complete`,
        {},
      ),

    // chat (Valeo AI: Claude when the server has keys, offline replies otherwise)
    starters: () => request<{ starters: string[] }>('GET', '/chat/starters'),
    newConversation: (title: string) =>
      request<{ conversation: { id: number; title: string } }>(
        'POST',
        '/chat/conversations',
        { title },
      ),
    conversation: (id: number) =>
      request<{
        conversation: { id: number; title: string };
        messages: ChatMessage[];
      }>('GET', `/chat/conversations/${id}`),
    send: (
      conversationId: number,
      text: string,
      channel: 'text' | 'voice' = 'text',
    ) =>
      request<SendMessageResponse>(
        'POST',
        `/chat/conversations/${conversationId}/messages`,
        { text, channel },
      ),

    // Valeo coach and tests
    recommendations: () =>
      request<{ items: ValeoItem[]; summary: string; count: number }>(
        'GET',
        '/recommendations',
      ),
    referral: (
      itemId: string,
      source:
        | 'today'
        | 'twin'
        | 'chat'
        | 'voice'
        | 'menu'
        | 'system'
        | 'insight',
    ) =>
      request<{ referral: { id: number; itemId: string; url: string } }>(
        'POST',
        '/referrals',
        { itemId, source },
      ),
  };
}

export type ValeoApi = ReturnType<typeof createValeoApi>;
