/**
 * User-configurable verification settings.
 *
 * The plugin decides when a defect counts as fixed by evidence level; every
 * level carries its own observation window so the verify queue always drains.
 * Values live in `data.json` under `settings` and override the deployment
 * defaults from the profile config.
 */

export const DEFAULT_SETTINGS = {
  /** Turn evidence-based auto transitions on or off as a whole. */
  autoVerify: true,
  /** Let weak evidence (model claim / timed-out fix) close itself after its window. */
  weakAutoClose: true,
  /** Keep capturing build/test/run failures outside a QA session. */
  captureToolFailures: false,
  /** How long one QA request keeps failure capture on. */
  qaModeHours: 2,
  /**
   * How a user message becomes a defect:
   * - model: the agent decides by calling qa_from_user_report (default)
   * - candidate: strong short symptoms enter 待确认 for review
   * - rules: deterministic keyword extraction (legacy)
   */
  userReportMode: 'model',
  /** Archive closed/ignored defects automatically once they go quiet. */
  autoArchive: true,
  /** Age in days before a terminal defect is archived automatically. */
  archiveAfterDays: 30,
  /** Hours a defect may stay in 修复中 without new evidence before it moves on. */
  staleProgressHours: 2,
  /** Warn when the verify queue grows past this many records. */
  verifyWarnAt: 20,
  /** Observation windows in hours, one per evidence level. */
  windows: {
    rerun: 24,
    git: 24,
    check: 48,
    claim: 72,
    timeout: 72,
  },
};

export const SETTINGS_LIMITS = {
  staleProgressHours: [1, 720],
  verifyWarnAt: [1, 200],
  qaModeHours: [1, 24],
  archiveAfterDays: [1, 3650],
  window: [1, 168],
};

const WINDOW_KEYS = Object.keys(DEFAULT_SETTINGS.windows);

function clampInt(value, fallback, [min, max]) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

const USER_REPORT_MODES = ['model', 'candidate', 'rules'];

function clampBool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

function clampMode(value, fallback) {
  return USER_REPORT_MODES.includes(value) ? value : fallback;
}

/** Normalize a partial or untrusted settings object into the canonical shape. */
export function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const windows = source.windows && typeof source.windows === 'object' ? source.windows : {};
  const nextWindows = {};
  for (const key of WINDOW_KEYS) {
    nextWindows[key] = clampInt(
      windows[key],
      DEFAULT_SETTINGS.windows[key],
      SETTINGS_LIMITS.window,
    );
  }
  return {
    autoVerify: clampBool(source.autoVerify, DEFAULT_SETTINGS.autoVerify),
    weakAutoClose: clampBool(source.weakAutoClose, DEFAULT_SETTINGS.weakAutoClose),
    captureToolFailures: clampBool(source.captureToolFailures, DEFAULT_SETTINGS.captureToolFailures),
    qaModeHours: clampInt(source.qaModeHours, DEFAULT_SETTINGS.qaModeHours, SETTINGS_LIMITS.qaModeHours),
    userReportMode: clampMode(source.userReportMode, DEFAULT_SETTINGS.userReportMode),
    autoArchive: clampBool(source.autoArchive, DEFAULT_SETTINGS.autoArchive),
    archiveAfterDays: clampInt(source.archiveAfterDays, DEFAULT_SETTINGS.archiveAfterDays, SETTINGS_LIMITS.archiveAfterDays),
    staleProgressHours: clampInt(
      source.staleProgressHours,
      DEFAULT_SETTINGS.staleProgressHours,
      SETTINGS_LIMITS.staleProgressHours,
    ),
    verifyWarnAt: clampInt(
      source.verifyWarnAt,
      DEFAULT_SETTINGS.verifyWarnAt,
      SETTINGS_LIMITS.verifyWarnAt,
    ),
    windows: nextWindows,
  };
}

/** Merge a patch onto the current settings and normalize the result. */
export function mergeSettings(current, patch) {
  const base = normalizeSettings(current);
  const next = patch && typeof patch === 'object' ? patch : {};
  return normalizeSettings({
    ...base,
    ...next,
    windows: {
      ...base.windows,
      ...(next.windows && typeof next.windows === 'object' ? next.windows : {}),
    },
  });
}

export default { DEFAULT_SETTINGS, SETTINGS_LIMITS, normalizeSettings, mergeSettings };