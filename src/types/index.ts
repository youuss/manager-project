export type Role = 'rd' | 'pm' | 'qa' | 'fe' | 'server';

export interface Staff {
  name: string;
  role: Role;
}

export type PhaseType =
  | 'detail_review'
  | 'tech_review'
  | 'dev'
  | 'integration'
  | 'bug_fix'
  | 'release';

export interface Phase {
  type: PhaseType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  owner: string; // Staff account
  url?: string; // Optional URL for docs
}

export interface Requirement {
  id: string;
  name: string;
  /**
   * 需求来源标签：
   * - biz: 来源于 requireList（业务需求）
   * - tech: 来源于 taskList（技术需求）
   */
  tag?: 'biz' | 'tech';
  phases: Phase[];
}

export interface StaffProfile {
  name: string;
  account: string;
}

export interface AppData {
  requirements: Requirement[];
  staffs: StaffProfile[]; // Staff profiles for autocomplete & display
}

export interface AppSettings {
  apiBaseUrl: string;
  apiToken: string;
}
