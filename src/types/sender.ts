export type ContactStatus = 'pending' | 'opened' | 'sent' | 'skipped' | 'blocked';

export interface Contact {
  id: string;
  phone: string;
  name: string;
  message: string;
  consent: boolean;
  status: ContactStatus;
  openedAt?: number;
  sentAt?: number;
  rewrittenMessage?: string;
  aiAnalysis?: string;
}

export interface OpenedLogEntry {
  id: string;
  phone: string;
  name?: string;
  time: number;
}

export interface OperationalRules {
  minGap: number;
  hourCap: number;
  dayCap: number;
  startTime: string;
  endTime: string;
  weekdays: boolean;
  includeUnsubscribeFooter?: boolean;
  aiRewriteEnabled?: boolean;
  useTimeGap?: boolean;
  useCaps?: boolean;
  useTimeWindow?: boolean;
}

export interface SenderState {
  queue: Contact[];
  openedLog: OpenedLogEntry[];
  suppressed: string[];
  rules: OperationalRules;
  paused: boolean;
  currentId: string | null;
  nextAllowedAt: number;
  draftMessage: string;
}

export interface ImportSummary {
  fileName: string;
  added: number;
  eligibleAdded: number;
  consentBlockedAdded: number;
  skipped: number;
  timestamp: number;
}

export type WorkspaceSection =
  | 'numbers'
  | 'import'
  | 'suppression'
  | 'report'
  | 'extension';

export type QueueFilter = 'all' | 'eligible' | 'opened' | 'sent' | 'skipped' | 'blocked';

export interface FeedbackNotice {
  id: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  text: string;
}

export interface DispatchCheck {
  ready: boolean;
  reason?: string;
  waitSeconds: number;
  hourCount: number;
  dayCount: number;
}
