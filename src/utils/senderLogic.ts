import {
  Contact,
  DispatchCheck,
  OpenedLogEntry,
  OperationalRules,
  SenderState,
} from '../types/sender';

export const DEFAULT_RULES: OperationalRules = {
  minGap: 15,
  hourCap: 30,
  dayCap: 100,
  startTime: '08:00',
  endTime: '17:30',
  weekdays: false,
  includeUnsubscribeFooter: false,
  aiRewriteEnabled: true,
  useTimeGap: false,
  useCaps: false,
  useTimeWindow: false,
};

export const UNSUBSCRIBE_FOOTER_TEXT =
  '\n\nCaso não deseje mais receber nossas mensagens, responda SAIR.';

export const POSITIVE_CONSENT_VALUES = [
  'sim',
  's',
  'true',
  '1',
  'yes',
  'optin',
  'opt-in',
  'autorizado',
] as const;

interface SheetJSWorkBook {
  SheetNames: string[];
  Sheets: Record<string, unknown>;
}

interface SheetJSGlobal {
  read: (data: ArrayBuffer, opts: { type: 'array' }) => SheetJSWorkBook;
  utils: {
    sheet_to_json: (
      sheet: unknown,
      opts: { header: number; defval: string; raw: boolean }
    ) => unknown[][];
    aoa_to_sheet: (data: unknown[][]) => unknown;
    book_new: () => SheetJSWorkBook;
    book_append_sheet: (wb: SheetJSWorkBook, ws: unknown, name: string) => void;
  };
  writeFile: (wb: SheetJSWorkBook, filename: string) => void;
  write: (wb: SheetJSWorkBook, opts: { bookType: 'xlsx'; type: 'array' }) => ArrayBuffer;
}

declare global {
  interface Window {
    XLSX?: SheetJSGlobal;
  }
}

export function onlyDigits(value: unknown): string {
  return String(value ?? '').replace(/\D/g, '');
}

export function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function normalizePhone(value: unknown): string | null {
  let digits = onlyDigits(value);
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  return /^55\d{10,11}$/.test(digits) ? digits : null;
}

export function formatPhoneDisplay(phone: string): string {
  const digits = onlyDigits(phone);
  if (digits.length === 13 && digits.startsWith('55')) {
    const ddd = digits.slice(2, 4);
    const part1 = digits.slice(4, 9);
    const part2 = digits.slice(9, 13);
    return `+55 (${ddd}) ${part1}-${part2}`;
  }
  if (digits.length === 12 && digits.startsWith('55')) {
    const ddd = digits.slice(2, 4);
    const part1 = digits.slice(4, 8);
    const part2 = digits.slice(8, 12);
    return `+55 (${ddd}) ${part1}-${part2}`;
  }
  return phone;
}

export function isPositiveConsent(value: unknown): boolean {
  return POSITIVE_CONSENT_VALUES.includes(
    String(value ?? '').trim().toLowerCase() as (typeof POSITIVE_CONSENT_VALUES)[number]
  );
}

export function isValidRules(rules: OperationalRules): boolean {
  return (
    Number.isInteger(rules.minGap) &&
    rules.minGap >= 5 &&
    rules.minGap <= 3600 &&
    Number.isInteger(rules.hourCap) &&
    rules.hourCap >= 1 &&
    rules.hourCap <= 200 &&
    Number.isInteger(rules.dayCap) &&
    rules.dayCap >= 1 &&
    rules.dayCap <= 500 &&
    rules.hourCap <= rules.dayCap &&
    /^\d{2}:\d{2}$/.test(rules.startTime) &&
    /^\d{2}:\d{2}$/.test(rules.endTime) &&
    rules.startTime < rules.endTime
  );
}

export function pruneOpenedLog(log: OpenedLogEntry[], referenceNow = Date.now()): OpenedLogEntry[] {
  const d = new Date(referenceNow);
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return log.filter((entry) => entry.time >= dayStart - 86400000);
}

export function computeOpeningCounts(
  log: OpenedLogEntry[],
  referenceNow = Date.now()
): { day: number; hour: number } {
  const d = new Date(referenceNow);
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const hourStart = referenceNow - 3600000;
  const recent = pruneOpenedLog(log, referenceNow);
  return {
    day: recent.filter((entry) => entry.time >= dayStart).length,
    hour: recent.filter((entry) => entry.time >= hourStart).length,
  };
}

export function getWaitMs(nextAllowedAt: number, referenceNow = Date.now()): number {
  return Math.max(0, (nextAllowedAt || 0) - referenceNow);
}

export function isWithinWindow(rules: OperationalRules, referenceNow = Date.now()): boolean {
  if (!rules.useTimeWindow) return true;
  const d = new Date(referenceNow);
  const day = d.getDay();
  const mins = d.getHours() * 60 + d.getMinutes();
  const [sh, sm] = rules.startTime.split(':').map(Number);
  const [eh, em] = rules.endTime.split(':').map(Number);
  return (!rules.weekdays || (day >= 1 && day <= 5)) && mins >= sh * 60 + sm && mins < eh * 60 + em;
}

export function isEligibleContact(contact: Contact, suppressed: string[]): boolean {
  return (
    contact.consent === true &&
    contact.status === 'pending' &&
    !suppressed.includes(contact.phone)
  );
}

export function getContactDisplayStatus(
  contact: Contact,
  suppressed: string[]
): {
  label: string;
  tone: 'pending' | 'opened' | 'sent' | 'skipped' | 'blocked';
} {
  if (!contact.consent) {
    return { label: 'Sem autorização', tone: 'blocked' };
  }
  if (suppressed.includes(contact.phone) || contact.status === 'blocked') {
    return { label: 'Bloqueado', tone: 'blocked' };
  }
  if (contact.status === 'sent') {
    return { label: 'Marcado enviado', tone: 'sent' };
  }
  if (contact.status === 'opened') {
    return { label: 'Conversa aberta', tone: 'opened' };
  }
  if (contact.status === 'skipped') {
    return { label: 'Pulado', tone: 'skipped' };
  }
  return { label: 'Pendente', tone: 'pending' };
}

export function formatShortLocalPhone(phone: string): string {
  const digits = onlyDigits(phone);
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return digits.slice(2);
  }
  return digits || phone;
}

export function parseBulkPhoneInput(input: string): string[] {
  return input
    .split(/[\n,;|\t]+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
}

export function interpolateMessage(
  contact: Pick<Contact, 'message' | 'name' | 'phone' | 'rewrittenMessage'>,
  includeUnsubscribeFooter = false
): string {
  const source = contact.rewrittenMessage?.trim() || contact.message;
  const base = source
    .replace(/\{nome\}/gi, contact.name || '')
    .replace(/\{telefone\}/gi, contact.phone)
    .trimEnd();
  if (!includeUnsubscribeFooter) {
    return base;
  }
  return `${base}${UNSUBSCRIBE_FOOTER_TEXT}`;
}

export function buildWhatsAppUrl(
  contact: Pick<Contact, 'message' | 'name' | 'phone' | 'rewrittenMessage'>,
  includeUnsubscribeFooter = false
): string {
  const msg = interpolateMessage(contact, includeUnsubscribeFooter);
  return `https://wa.me/${contact.phone}?text=${encodeURIComponent(msg)}`;
}

export function evaluateDispatchReadiness(
  state: SenderState,
  referenceNow = Date.now()
): DispatchCheck {
  const { hour, day } = computeOpeningCounts(state.openedLog, referenceNow);
  const waitSeconds = state.rules.useTimeGap
    ? Math.ceil(getWaitMs(state.nextAllowedAt, referenceNow) / 1000)
    : 0;
  const nextEligible = state.queue.find((c) => isEligibleContact(c, state.suppressed));

  if (state.paused) {
    return {
      ready: false,
      reason: 'Fila pausada.',
      waitSeconds,
      hourCount: hour,
      dayCount: day,
    };
  }
  if (state.rules.useTimeWindow && !isWithinWindow(state.rules, referenceNow)) {
    return {
      ready: false,
      reason: 'Fora do horário operacional configurado.',
      waitSeconds,
      hourCount: hour,
      dayCount: day,
    };
  }
  if (state.rules.useCaps && hour >= state.rules.hourCap) {
    return {
      ready: false,
      reason: 'Limite operacional por hora configurado atingido.',
      waitSeconds,
      hourCount: hour,
      dayCount: day,
    };
  }
  if (state.rules.useCaps && day >= state.rules.dayCap) {
    return {
      ready: false,
      reason: 'Limite operacional diário configurado atingido.',
      waitSeconds,
      hourCount: hour,
      dayCount: day,
    };
  }
  if (state.rules.useTimeGap && waitSeconds > 0) {
    return {
      ready: false,
      reason: `Aguarde ${waitSeconds} segundos antes de enviar a próxima mensagem.`,
      waitSeconds,
      hourCount: hour,
      dayCount: day,
    };
  }
  if (!nextEligible) {
    return {
      ready: false,
      reason: 'Não há contatos pendentes na fila.',
      waitSeconds,
      hourCount: hour,
      dayCount: day,
    };
  }

  return {
    ready: true,
    waitSeconds: 0,
    hourCount: hour,
    dayCount: day,
  };
}

export function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (quoted && input[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if ((ch === ',' || ch === ';') && !quoted) {
      row.push(value.trim());
      value = '';
    } else if (ch === '\n' && !quoted) {
      row.push(value.trim());
      rows.push(row);
      row = [];
      value = '';
    } else if (ch !== '\r') {
      value += ch;
    }
  }

  row.push(value.trim());
  if (row.some(Boolean)) {
    rows.push(row);
  }
  return rows;
}

export function rowsToContacts(
  rows: unknown[][],
  existingQueue: Contact[],
  suppressed: string[]
): {
  out: Contact[];
  added: number;
  eligibleAdded: number;
  consentBlockedAdded: number;
  skipped: number;
} {
  if (!rows.length) {
    throw new Error('Arquivo vazio.');
  }

  const headers = rows[0].map(normalizeHeader);
  const idx = (names: string[]) => headers.findIndex((x) => names.includes(x));

  const pi = idx(['telefone', 'celular', 'whatsapp', 'phone', 'mobile', 'numero', 'contato']);
  const ni = idx(['nome', 'name', 'cliente', 'empresa']);
  const mi = idx(['mensagem', 'message', 'texto']);
  const ci = idx(['consentimento', 'consent', 'optin', 'autorizacao']);

  if (pi < 0 || mi < 0 || ci < 0) {
    throw new Error('A planilha precisa das colunas telefone, mensagem e consentimento.');
  }

  const existing = new Set(existingQueue.map((c) => c.phone));
  let added = 0;
  let eligibleAdded = 0;
  let consentBlockedAdded = 0;
  let skipped = 0;
  const out: Contact[] = [];

  for (const r of rows.slice(1)) {
    const rowArr = Array.isArray(r) ? r : [];
    const normalizedPhone = normalizePhone(rowArr[pi]);
    const consent = isPositiveConsent(rowArr[ci]);
    const msg = String(rowArr[mi] ?? '').trim();

    if (!normalizedPhone || !msg || existing.has(normalizedPhone) || suppressed.includes(normalizedPhone)) {
      skipped++;
      continue;
    }

    existing.add(normalizedPhone);
    out.push({
      id: crypto.randomUUID(),
      phone: normalizedPhone,
      name: ni >= 0 ? String(rowArr[ni] ?? '').trim() : '',
      message: msg,
      consent,
      status: consent ? 'pending' : 'blocked',
    });

    added++;
    if (consent) {
      eligibleAdded++;
    } else {
      consentBlockedAdded++;
    }
  }

  return { out, added, eligibleAdded, consentBlockedAdded, skipped };
}

export async function parseSpreadsheetFile(file: File): Promise<unknown[][]> {
  if (/\.xlsx?$/i.test(file.name)) {
    if (!window.XLSX) {
      throw new Error('Biblioteca Excel não carregada.');
    }
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Planilha sem abas válidas.');
    }
    return window.XLSX.utils.sheet_to_json(wb.Sheets[firstSheetName], {
      header: 1,
      defval: '',
      raw: false,
    });
  }

  return parseCsvRows(await file.text());
}

export const SAMPLE_IMPORT_ROWS = [
  ['telefone', 'nome', 'mensagem', 'consentimento'],
  [
    '11999990001',
    'Mariana Costa',
    'Olá {nome}, confirmando o atendimento agendado para sua empresa. Podemos ajudar em algo mais?',
    'SIM',
  ],
  [
    '5521988880002',
    'Carlos Eduardo',
    'Oi {nome}, conforme sua solicitação pelo nosso site, segue o resumo atualizado para o telefone {telefone}.',
    'AUTORIZADO',
  ],
  [
    '31977770003',
    'Fernanda Lima',
    'Olá {nome}, contato pendente de confirmação prévia.',
    'NAO',
  ],
];

export function buildTemplateXlsxBuffer(): ArrayBuffer | null {
  if (!window.XLSX) return null;
  const wb = window.XLSX.utils.book_new();
  const ws = window.XLSX.utils.aoa_to_sheet(SAMPLE_IMPORT_ROWS);
  window.XLSX.utils.book_append_sheet(wb, ws, 'Contatos');
  return window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
}

export function downloadTemplateSpreadsheet(): 'xlsx' | 'csv' {
  if (window.XLSX) {
    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.aoa_to_sheet(SAMPLE_IMPORT_ROWS);
    window.XLSX.utils.book_append_sheet(wb, ws, 'Contatos');
    window.XLSX.writeFile(wb, 'MODELO-IMPORTACAO.xlsx');
    return 'xlsx';
  }

  const csvContent = SAMPLE_IMPORT_ROWS
    .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'MODELO-IMPORTACAO.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return 'csv';
}

export function formatTimeStamp(ts: number): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(ts));
}
