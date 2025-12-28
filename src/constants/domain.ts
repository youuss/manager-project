import type { PhaseType, Role } from '../types';

export const ROLES = {
  RD: 'rd',
  PM: 'pm',
  QA: 'qa',
  FE: 'fe',
  SERVER: 'server',
} as const satisfies Record<string, Role>;

export const PHASE_TYPES = {
  DETAIL_REVIEW: 'detail_review',
  TECH_REVIEW: 'tech_review',
  DEV: 'dev',
  INTEGRATION: 'integration',
  BUG_FIX: 'bug_fix',
  RELEASE: 'release',
} as const satisfies Record<string, PhaseType>;

export const PHASE_TYPE_OPTIONS = [
  { value: PHASE_TYPES.DETAIL_REVIEW, label: '需求细评' },
  { value: PHASE_TYPES.TECH_REVIEW, label: '方案评审' },
  { value: PHASE_TYPES.DEV, label: '开发' },
  { value: PHASE_TYPES.INTEGRATION, label: '联调' },
  { value: PHASE_TYPES.BUG_FIX, label: '缺陷跟进' },
  { value: PHASE_TYPES.RELEASE, label: '上线' },
] as const satisfies ReadonlyArray<{ value: PhaseType; label: string }>;

export const PHASE_TYPE_LABELS: Record<PhaseType, string> = {
  [PHASE_TYPES.DETAIL_REVIEW]: '需求细评',
  [PHASE_TYPES.TECH_REVIEW]: '方案评审',
  [PHASE_TYPES.DEV]: '开发',
  [PHASE_TYPES.INTEGRATION]: '联调',
  [PHASE_TYPES.BUG_FIX]: '缺陷跟进',
  [PHASE_TYPES.RELEASE]: '上线',
};

export const PHASE_TYPE_SHORT_LABELS: Record<PhaseType, string> = {
  // 单字母标识：保证唯一 & 便于任务块紧凑展示
  // DR: Detail Review -> R（Review）
  // TR: Tech Review   -> T（Tech）
  // DEV              -> D（Dev）
  // INTEGRATION      -> I（Integration）
  // BUG_FIX          -> B（Bug）
  // RELEASE          -> L（Launch）
  [PHASE_TYPES.DETAIL_REVIEW]: 'R',
  [PHASE_TYPES.TECH_REVIEW]: 'T',
  [PHASE_TYPES.DEV]: 'D',
  [PHASE_TYPES.INTEGRATION]: 'I',
  [PHASE_TYPES.BUG_FIX]: 'B',
  [PHASE_TYPES.RELEASE]: 'L',
};
