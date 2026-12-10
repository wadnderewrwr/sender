import { SenderState } from '../types/sender';
import { DEFAULT_RULES, pruneOpenedLog } from './senderLogic';

const STORAGE_KEY = 'nacionalSender';

export function createInitialState(): SenderState {
  return {
    queue: [],
    openedLog: [],
    suppressed: [],
    rules: { ...DEFAULT_RULES },
    paused: true,
    currentId: null,
    nextAllowedAt: 0,
    draftMessage: '',
  };
}

export function loadSenderState(): SenderState {
  const initial = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<SenderState>;
    return {
      ...initial,
      ...parsed,
      queue: Array.isArray(parsed.queue) ? parsed.queue : [],
      openedLog: Array.isArray(parsed.openedLog) ? pruneOpenedLog(parsed.openedLog) : [],
      suppressed: Array.isArray(parsed.suppressed) ? parsed.suppressed : [],
      rules: {
        ...DEFAULT_RULES,
        ...(parsed.rules ?? {}),
      },
      paused: typeof parsed.paused === 'boolean' ? parsed.paused : true,
      currentId: parsed.currentId ?? null,
      nextAllowedAt: typeof parsed.nextAllowedAt === 'number' ? parsed.nextAllowedAt : 0,
      draftMessage: typeof parsed.draftMessage === 'string' ? parsed.draftMessage : '',
    };
  } catch {
    return initial;
  }
}

export function saveSenderState(state: SenderState): void {
  try {
    const sanitized: SenderState = {
      ...state,
      openedLog: pruneOpenedLog(state.openedLog),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors cleanly
  }
}
