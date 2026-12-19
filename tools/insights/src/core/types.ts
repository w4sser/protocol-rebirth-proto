// Normalized analytics model shared by the server (import + storage) and the UI (metrics + insights).
// Rules that shape every type here:
//  - missing is not zero: optional numbers are `number | null` (or absent), never defaulted to 0;
//  - every record keeps a source reference and its original observation timestamp (UTC ISO strings);
//  - categories that a person has not confirmed carry a status, so "suggested" never reads as "confirmed".

export type Quality = 'complete' | 'partial' | 'missing' | 'uncertain';
export type Precision = 'exact' | 'approximate';
export type LabelStatus = 'confirmed' | 'suggested' | 'unknown';

// ---------------------------------------------------------------- audience
export const PLATFORMS = ['tiktok', 'instagram', 'youtube', 'facebook', 'website', 'discord'] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABEL: Record<Platform, string> = {
  tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', website: 'Website', discord: 'Discord',
};
export const VIDEO_PLATFORMS: Platform[] = ['tiktok', 'instagram', 'youtube', 'facebook'];

export const FORMATS = ['rules', 'pov', 'fact', 'mystery', 'reveal', 'list', 'other'] as const;
export type Format = (typeof FORMATS)[number];
export const FORMAT_LABEL: Record<Format, string> = {
  rules: 'Rules / "If you ever..."', pov: 'POV', fact: 'Eerie fact', mystery: 'Mystery / storytelling',
  reveal: 'Reveal', list: 'List', other: 'Other',
};
export const FORMAT_SHORT: Record<Format, string> = {
  rules: 'Rules', pov: 'POV', fact: 'Facts', mystery: 'Mystery', reveal: 'Reveals', list: 'List', other: 'Other',
};

export const HOOKS = ['impossible_object', 'direct_warning', 'curiosity', 'pov_discovery', 'educational_fact', 'other'] as const;
export type Hook = (typeof HOOKS)[number];
export const HOOK_LABEL: Record<Hook, string> = {
  impossible_object: 'Impossible object in frame 0', direct_warning: 'Direct warning', curiosity: 'Curiosity / mystery',
  pov_discovery: 'POV discovery', educational_fact: 'Educational fact', other: 'Other / unknown',
};

export const VIDEO_METRICS = [
  'views', 'avgWatchS', 'pctWatched', 'completionRate', 'likes', 'comments', 'shares', 'saves',
  'followsGained', 'profileVisits', 'websiteVisits',
] as const;
export type VideoMetric = (typeof VIDEO_METRICS)[number];
export const METRIC_LABEL: Record<VideoMetric, string> = {
  views: 'Views', avgWatchS: 'Avg watch time', pctWatched: 'Avg % watched', completionRate: 'Completion rate',
  likes: 'Likes', comments: 'Comments', shares: 'Shares', saves: 'Saves', followsGained: 'Follows gained',
  profileVisits: 'Profile visits', websiteVisits: 'Website visits',
};
export const METRIC_UNIT: Record<VideoMetric, string> = {
  views: '', avgWatchS: 's', pctWatched: '%', completionRate: '%', likes: '', comments: '', shares: '', saves: '',
  followsGained: '', profileVisits: '', websiteVisits: '',
};

/** A piece of published content (usually one TRANSMISSION). One item can be published on several platforms. */
export interface ContentItem {
  id: string;
  transmission: number | null;
  title: string;
  durationS: number | null;
  format: Format | null;
  formatStatus: LabelStatus;
  hook: Hook | null;
  hookStatus: LabelStatus;
  /** Is a concrete, unusual object clearly visible in frame 0? null = not assessed. */
  frame0Object: boolean | null;
  frame0ObjectStatus: LabelStatus;
  notes?: string;
  sourceRef: string;
}

export interface Publication {
  key: string; // contentId|platform
  contentId: string;
  platform: Platform;
  publishedAt: string | null; // UTC ISO
  publishedAtPrecision: Precision;
  url?: string | null;
  sourceRef: string;
}

/** One reading of a post's metrics at one moment. Values are lifetime-to-date for that post, as the platform reported them. */
export interface VideoObservation {
  key: string; // contentId|platform|observedAt
  contentId: string;
  platform: Platform;
  observedAt: string; // UTC ISO
  observedAtPrecision: Precision;
  metrics: Partial<Record<VideoMetric, number>>;
  quality: Quality;
  notes?: string;
  sourceRef: string;
}

/** Time window a platform-level number covers. Never mix these: a rolling 7-day total is not a calendar week. */
export const SNAPSHOT_WINDOWS = ['rolling_7d', 'rolling_28d', 'last_48h', 'last_24h', 'lifetime', 'default_period'] as const;
export type SnapshotWindow = (typeof SNAPSHOT_WINDOWS)[number];
export const WINDOW_LABEL: Record<SnapshotWindow, string> = {
  rolling_7d: 'rolling 7 days', rolling_28d: 'rolling 28 days', last_48h: 'last 48 h', last_24h: 'last 24 h',
  lifetime: 'total (point in time)', default_period: 'platform default period (length not recorded)',
};

/** A platform/account-level number read at one moment (e.g. TikTok 7-day views, Discord members). */
export interface ChannelSnapshot {
  key: string; // platform|metric|window|observedAt
  platform: Platform;
  observedAt: string;
  observedAtPrecision: Precision;
  window: SnapshotWindow;
  metric: string; // views, followers, profileVisits, likes, comments, shares, watchHours, visits, members, forYouPct, searchPct
  value: number;
  quality: Quality;
  notes?: string;
  sourceRef: string;
}

export interface ContentOverride {
  contentId: string;
  format?: Format | null;
  formatStatus?: LabelStatus;
  hook?: Hook | null;
  hookStatus?: LabelStatus;
  frame0Object?: boolean | null;
  frame0ObjectStatus?: LabelStatus;
  updatedAt: string;
}

export interface MarketingData {
  content: ContentItem[];
  publications: Publication[];
  observations: VideoObservation[];
  snapshots: ChannelSnapshot[];
  caveats: { key: string; text: string; sourceRef: string }[];
}

// ---------------------------------------------------------------- game
export type RaidOutcome = 'extracted' | 'died' | 'timeout' | 'abandoned';
export type DeviceClass = 'ios' | 'android' | 'desktop' | 'unknown';

export interface RaidEvent { t: number; type: string; [k: string]: unknown }

/** Session block added to run-log records from game version 2.41.3 (optional; older logs have none). */
export interface RaidSession {
  rid: string; // unique per raid instance
  sid: string; // anonymous session id, rotates after 30 min without raid activity
  prevSid: string | null; // session this device used before sid (links sessions on one device)
  start: 'voluntary' | 'auto_retry';
  startedAt: number; // wall ms (UTC epoch)
  endedAt?: number | null;
  resultSeenAt?: number | null;
  returnedAt?: number | null;
}

export interface RaidRecord {
  key: string;
  v: string | null;
  raidId: string | null;
  mode: string | null;
  ftue: boolean;
  area: string | null;
  deviceClass: DeviceClass;
  device: { w?: number; h?: number; dpr?: number; touch?: boolean; ua?: string } | null;
  outcome: RaidOutcome | null;
  durationMs: number | null;
  zonesReached: number | null;
  enemiesKilled: number | null;
  shotsFired: number | null;
  shotsHit: number | null;
  damageTaken: number | null;
  /** Value of loot added to the bag during the raid (collected, not necessarily extracted). */
  lootCollected: number | null;
  idleGaps: number | null;
  firsts: { move: number | null; shot: number | null; hit: number | null; kill: number | null; loot: number | null; extract: number | null };
  deathCause: string | null;
  deathZone: string | null;
  areasEntered: string[];
  choices: { zone: string; kind: string }[];
  eventsTruncated: boolean;
  session: RaidSession | null;
  /** Position in the export it first arrived in (exports are oldest first) and that export's id. */
  batch: { id: string; index: number; size: number } | null;
  startedAt: string | null; // UTC ISO, only when the record has session data
  warnings: string[];
  sourceRef: string;
}

export interface PerfReport {
  key: string;
  kind: 'perf-log' | 'profiler';
  version: string | null;
  area: string | null;
  quality: string | null;
  deviceClass: DeviceClass;
  deviceLabel: string | null;
  viewport: string | null;
  capturedAt: string | null; // when known (user supplied) else null
  importedAt: string;
  frames: number | null;
  avgFps: number | null;
  avgFrameMs: number | null;
  medianFrameMs: number | null; // profiler only
  p95FrameMs: number | null; // profiler only
  worstFrameMs: number | null; // perf-log only
  spikesOver50: number | null; // perf-log only
  spikes: { atS: number; ms: number; level: string | null; room: string | null; what: string }[];
  sourceRef: string;
}

// ---------------------------------------------------------------- development
export const PR_CATEGORIES = ['gameplay', 'ux', 'art', 'performance', 'bugfix', 'infrastructure', 'documentation', 'other'] as const;
export type PrCategory = (typeof PR_CATEGORIES)[number];
export const PR_CATEGORY_LABEL: Record<PrCategory, string> = {
  gameplay: 'Gameplay', ux: 'UX', art: 'Art', performance: 'Performance', bugfix: 'Bug fixes',
  infrastructure: 'Infrastructure', documentation: 'Documentation', other: 'Other',
};

export interface PullRequest {
  key: string; // number as string
  number: number;
  title: string;
  state: 'open' | 'closed';
  draft: boolean;
  createdAt: string;
  mergedAt: string | null;
  closedAt: string | null;
  labels: string[];
  url: string;
  category: PrCategory;
  categorySource: 'label' | 'title' | 'none';
  version: string | null;
}

export type IssueStateType = 'triage' | 'backlog' | 'unstarted' | 'started' | 'completed' | 'canceled' | 'unknown';
export interface Issue {
  key: string; // identifier
  identifier: string;
  title: string;
  status: string;
  stateType: IssueStateType;
  priority: number | null; // 0 none, 1 urgent, 2 high, 3 medium, 4 low
  labels: string[];
  createdAt: string | null;
  completedAt: string | null;
  canceledAt: string | null;
  url: string | null;
  sourceRef: string;
}

// ---------------------------------------------------------------- sources + dataset
export type SourceKind = 'github' | 'linear' | 'marketing' | 'raids' | 'perf';
export interface SourceStatus {
  kind: SourceKind;
  status: 'connected' | 'imported' | 'unavailable' | 'not_imported' | 'error';
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  message: string | null;
  count: number;
  meta?: Record<string, unknown>;
}

export interface ImportLogEntry {
  id: number;
  at: string;
  kind: string;
  filename: string | null;
  added: number;
  updated: number;
  duplicates: number;
  errors: string[];
  warnings: string[];
  ok: boolean;
}

export interface Dataset {
  generatedAt: string;
  demo: boolean;
  marketing: MarketingData;
  raids: RaidRecord[];
  perf: PerfReport[];
  prs: PullRequest[];
  issues: Issue[];
  repoVersion: { version: string; source: string; fetchedAt: string } | null;
  sources: SourceStatus[];
  imports: ImportLogEntry[];
}

export interface ImportResult {
  ok: boolean;
  added: number;
  updated: number;
  duplicates: number;
  errors: string[];
  warnings: string[];
}
