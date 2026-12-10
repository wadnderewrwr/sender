import { useMemo, useState } from 'react';
import {
  Ban,
  Copy,
  Download,
  History,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Contact,
  DispatchCheck,
  OpenedLogEntry,
  OperationalRules,
  QueueFilter,
  SenderState,
} from '../types/sender';
import {
  formatPhoneDisplay,
  formatTimeStamp,
  getContactDisplayStatus,
  interpolateMessage,
  isEligibleContact,
} from '../utils/senderLogic';

interface QueueAndReportPanelProps {
  queue: Contact[];
  suppressed: string[];
  openedLog: OpenedLogEntry[];
  currentId: string | null;
  rules: OperationalRules;
  dispatchCheck: DispatchCheck;
  stateSnapshot: SenderState;
  initialSubView?: 'queue' | 'history';
  onBlockPhone: (phone: string) => void;
  onRemoveContact: (contactId: string) => void;
  onClearQueue: () => void;
  onResetAllData: () => void;
  onNotify: (tone: 'success' | 'warning' | 'error' | 'info', text: string) => void;
}

const FILTER_OPTIONS: Array<{ id: QueueFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'eligible', label: 'Pendentes' },
  { id: 'opened', label: 'Abertas' },
  { id: 'sent', label: 'Enviados' },
  { id: 'skipped', label: 'Pulados' },
  { id: 'blocked', label: 'Bloqueados' },
];

export function QueueAndReportPanel({
  queue,
  suppressed,
  openedLog,
  currentId,
  rules,
  dispatchCheck,
  stateSnapshot,
  initialSubView = 'queue',
  onBlockPhone,
  onRemoveContact,
  onClearQueue,
  onResetAllData,
  onNotify,
}: QueueAndReportPanelProps) {
  const [subView, setSubView] = useState<'queue' | 'history'>(initialSubView);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const stats = useMemo(() => {
    const pending = queue.filter((c) => isEligibleContact(c, suppressed)).length;
    const blocked = queue.filter(
      (c) => !c.consent || suppressed.includes(c.phone) || c.status === 'blocked'
    ).length;
    const sent = queue.filter((c) => c.status === 'sent').length;
    const skipped = queue.filter((c) => c.status === 'skipped').length;
    return { pending, blocked, sent, skipped };
  }, [queue, suppressed]);

  const filteredQueue = useMemo(() => {
    const term = search.trim().toLowerCase();
    return queue.filter((contact) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'eligible'
            ? isEligibleContact(contact, suppressed)
            : filter === 'blocked'
              ? !contact.consent || suppressed.includes(contact.phone) || contact.status === 'blocked'
              : contact.status === filter;

      if (!matchesFilter) return false;
      if (!term) return true;

      return (
        contact.name.toLowerCase().includes(term) ||
        contact.phone.includes(term) ||
        formatPhoneDisplay(contact.phone).toLowerCase().includes(term) ||
        contact.message.toLowerCase().includes(term)
      );
    });
  }, [queue, filter, search, suppressed]);

  const orderedLog = useMemo(
    () => [...openedLog].sort((a, b) => b.time - a.time),
    [openedLog]
  );

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('success', 'Mensagem copiada.');
    } catch {
      onNotify('warning', 'Não foi possível copiar automaticamente.');
    }
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(stateSnapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nacional-sender-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('success', 'Backup JSON exportado.');
  };

  return (
    <div className="space-y-4">
      {/* Compact Stats Bar */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">Pendentes autorizados</p>
          <p className="mt-0.5 font-mono text-lg font-semibold text-[#007a6c] tabular-nums">
            {stats.pending}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">Marcados enviados</p>
          <p className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {stats.sent}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">Aberturas (hora / dia)</p>
          <p className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {dispatchCheck.hourCount}/{rules.hourCap}{' '}
            <span className="text-xs font-normal text-slate-400">·</span>{' '}
            {dispatchCheck.dayCount}/{rules.dayCap}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">Sem autorização / bloq.</p>
          <p className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {stats.blocked}
          </p>
        </div>
      </div>

      {/* Subview switcher + Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('queue')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                subView === 'queue'
                  ? 'bg-[#009988] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Fila de contatos ({queue.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('history')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                subView === 'history'
                  ? 'bg-[#009988] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Histórico de aberturas ({orderedLog.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Backup JSON
            </button>
            {confirmReset ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmReset(false);
                  }}
                  className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Confirmar reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-700"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                Zerar dados locais
              </button>
            )}
          </div>
        </div>

        {subView === 'queue' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-1">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      filter === opt.id
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar na fila..."
                    className="w-48 rounded-md border border-slate-300 bg-white py-1 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#009988] focus:outline-none"
                  />
                </div>
                {queue.length > 0 &&
                  (confirmClear ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClearQueue();
                          setConfirmClear(false);
                        }}
                        className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white"
                      >
                        Limpar fila
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-red-700"
                    >
                      Limpar fila
                    </button>
                  ))}
              </div>
            </div>

            {filteredQueue.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {queue.length === 0
                  ? 'Nenhum contato na fila ainda. Digite números acima ou importe uma planilha.'
                  : 'Nenhum contato encontrado para esse filtro.'}
              </div>
            ) : (
              <div className="max-h-80 overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-2">Contato</th>
                      <th className="px-4 py-2">Telefone</th>
                      <th className="px-4 py-2">Mensagem</th>
                      <th className="px-4 py-2">Status</th>
                      <th className="px-4 py-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredQueue.map((contact) => {
                      const statusInfo = getContactDisplayStatus(contact, suppressed);
                      const isCurrent = contact.id === currentId;
                      const dotColor =
                        statusInfo.tone === 'sent'
                          ? 'bg-[#009988]'
                          : statusInfo.tone === 'opened'
                            ? 'bg-amber-500'
                            : statusInfo.tone === 'blocked'
                              ? 'bg-red-600'
                              : statusInfo.tone === 'skipped'
                                ? 'bg-slate-400'
                                : 'bg-emerald-600';

                      return (
                        <tr
                          key={contact.id}
                          className={isCurrent ? 'bg-amber-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="px-4 py-2 font-medium text-slate-900">
                            {contact.name || 'Contato'}
                          </td>
                          <td className="px-4 py-2 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {formatPhoneDisplay(contact.phone)}
                          </td>
                          <td className="max-w-xs truncate px-4 py-2 text-slate-600">
                            {interpolateMessage(
                              contact,
                              Boolean(rules.includeUnsubscribeFooter)
                            )}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                              <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                              {statusInfo.label}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="Copiar texto"
                                onClick={() =>
                                  handleCopyText(
                                    interpolateMessage(
                                      contact,
                                      Boolean(rules.includeUnsubscribeFooter)
                                    )
                                  )
                                }
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              {!suppressed.includes(contact.phone) && (
                                <button
                                  type="button"
                                  title="Enviar para lista de supressão"
                                  onClick={() => onBlockPhone(contact.phone)}
                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Remover"
                                onClick={() => onRemoveContact(contact.id)}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : orderedLog.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhuma conversa aberta nas últimas 48 horas. A abertura é registrada mesmo se a mensagem não for enviada.
          </div>
        ) : (
          <div className="max-h-80 overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2">Data / Hora</th>
                  <th className="px-4 py-2">Contato</th>
                  <th className="px-4 py-2">Telefone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orderedLog.map((entry, idx) => (
                  <tr key={`${entry.id}-${entry.time}-${idx}`} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatTimeStamp(entry.time)}
                    </td>
                    <td className="px-4 py-2 font-medium text-slate-900">
                      {entry.name || 'Contato'}
                    </td>
                    <td className="px-4 py-2 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatPhoneDisplay(entry.phone)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
