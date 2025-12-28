export const TIME_UNITS = {
  DAY: 'day',
  WEEK: 'week',
} as const;

export type TimeUnit = (typeof TIME_UNITS)[keyof typeof TIME_UNITS];

export const VIEW_MODES = {
  PERSON: 'person',
  REQUIREMENT: 'requirement',
} as const;

export type ViewMode = (typeof VIEW_MODES)[keyof typeof VIEW_MODES];

export const ROW_TYPES = {
  GROUP: 'group',
  TASK: 'task',
} as const;

export type RowType = (typeof ROW_TYPES)[keyof typeof ROW_TYPES];

export const GANTT_UI = {
  DAY_WIDTH_PX: 40,
  WEEK_WIDTH_PX: 15,
  BASE_ROW_HEIGHT_PX: 40,
  VIRTUAL_OVERSCAN: 10,
  SCROLL_TO_TODAY_DELAY_MS: 500,
} as const;
