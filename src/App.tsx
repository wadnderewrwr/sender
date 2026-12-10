import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  ChevronsRight,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Hash,
  Pause,
  Play,
  Puzzle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ExtensionPackageView } from './components/ExtensionPackageView';
import { GuideModal } from './components/GuideModal';
import { ImportWorkspace } from './components/ImportWorkspace';
import { OptionsSidebar } from './components/OptionsSidebar';
import { QueueAndReportPanel } from './components/QueueAndReportPanel';
import { RulesAndSuppression } from './components/RulesAndSuppression';
import { StudioComposer } from './components/StudioComposer';
import {
  Contact,
  FeedbackNotice,
  ImportSummary,
  OperationalRules,
  SenderState,
  WorkspaceSection,
} from './types/sender';
import { requestAiRewrite } from './utils/aiClient';
import { downloadChromeExtensionZip } from './utils/extensionPackager';
import {
  downloadTemplateSpreadsheet,
  evaluateDispatchReadiness,
  isEligibleContact,
  normalizePhone,
  parseBulkPhoneInput,
  pruneOpenedLog,
} from './utils/senderLogic';
import {
  createInitialState,
  loadSenderState,
  saveSenderState,
} from './utils/storage';

const MODE_TABS: Array<{
  id: WorkspaceSection;
  label: string;
  icon: typeof Hash;
}> = [
  { id: 'numbers', label: 'Números / Fila', icon: Hash },
  { id: 'import', label: 'Importar Excel / CSV', icon: FileSpreadsheet },
  { id: 'suppression', label: 'Lista de Supressão', icon: Ban },
  { id: 'report', label: 'Relatório e Histórico', icon: ClipboardList },
  { id: 'extension', label: 'Extensão Chrome (.zip)', icon: Puzzle },
];

export default function App() {
  const [state, setState] = useState<SenderState>(() => loadSenderState());
  const [activeMode, setActiveMode] = useState<WorkspaceSection>('numbers');
  const [showReportDrawer, setShowReportDrawer] = useState(false);
  const [lastImport, setLastImport] = useState<ImportSummary | null>(null);
  const [notice, setNotice] = useState<FeedbackNotice | null>(null);
  const [guideTopic, setGuideTopic] = useState<'howto' | 'consent' | 'limits' | null>(
    null
  );
  const [isPackagingZip, setIsPackagingZip] = useState(false);
  const [batchActive, setBatchActive] = useState(false);
  const [isRewritingAi, setIsRewritingAi] = useState(false);
  const [draftAiPreview, setDraftAiPreview] = useState<{
    analysis: string;
    rewrittenMessage: string;
  } | null>(null);
  const previousVariationsRef = useRef<string[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const updateState = useCallback((updater: (prev: SenderState) => SenderState) => {
    setState((prev) => {
      const next = updater(prev);
      saveSenderState(next);
      return next;
    });
  }, []);

  const notify = useCallback((tone: FeedbackNotice['tone'], text: string) => {
    setNotice({
      id: crypto.randomUUID(),
      tone,
      text,
    });
  }, []);

  const dispatchCheck = useMemo(
    () => evaluateDispatchReadiness(state, nowMs),
    [state, nowMs]
  );

  const pendingCount = useMemo(
    () => state.queue.filter((c) => isEligibleContact(c, state.suppressed)).length,
    [state.queue, state.suppressed]
  );

  const activeTarget = useMemo(() => {
    if (!batchActive) return null;
    if (state.currentId) {
      const cur = state.queue.find(
        (c) => c.id === state.currentId && isEligibleContact(c, state.suppressed)
      );
      if (cur) return cur;
    }
    return state.queue.find((c) => isEligibleContact(c, state.suppressed)) ?? null;
  }, [batchActive, state.currentId, state.queue, state.suppressed]);

  const prepareContactWithAi = useCallback(
    async (
      target: Contact,
      aiEnabled: boolean,
      fallbackBaseMessage: string
    ) => {
      const baseText = (target.message || fallbackBaseMessage).trim();
      if (!baseText) {
        notify('warning', 'Digite uma mensagem base antes de enviar.');
        setBatchActive(false);
        return;
      }

      if (!aiEnabled) {
        updateState((prev) => ({
          ...prev,
          paused: false,
          currentId: target.id,
          queue: prev.queue.map((c) =>
            c.id === target.id
              ? {
                  ...c,
                  message: c.message || baseText,
                  rewrittenMessage: undefined,
                  aiAnalysis: undefined,
                }
              : c
          ),
        }));
        return;
      }

      setIsRewritingAi(true);
      try {
        const result = await requestAiRewrite({
          baseMessage: baseText,
          contactName: target.name || undefined,
          contactPhone: target.phone,
          previousVariations: previousVariationsRef.current,
        });

        previousVariationsRef.current = [
          ...previousVariationsRef.current.slice(-8),
          result.rewrittenMessage,
        ];

        updateState((prev) => ({
          ...prev,
          paused: false,
          currentId: target.id,
          queue: prev.queue.map((c) =>
            c.id === target.id
              ? {
                  ...c,
                  message: c.message || baseText,
                  rewrittenMessage: result.rewrittenMessage,
                  aiAnalysis: result.analysis,
                }
              : c
          ),
        }));
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Erro ao analisar texto com IA.';
        notify('error', msg);
        setBatchActive(false);
      } finally {
        setIsRewritingAi(false);
      }
    },
    [notify, updateState]
  );

  const handleTogglePaused = () => {
    updateState((prev) => ({
      ...prev,
      paused: !prev.paused,
    }));
  };

  const handleChangeDraftMessage = (value: string) => {
    updateState((prev) => ({
      ...prev,
      draftMessage: value,
    }));
  };

  const handleApplyDraftToPending = () => {
    const text = state.draftMessage.trim();
    if (!text) return;
    let updatedCount = 0;
    updateState((prev) => ({
      ...prev,
      queue: prev.queue.map((item) => {
        if (item.status === 'pending') {
          updatedCount++;
          return {
            ...item,
            message: text,
            rewrittenMessage: undefined,
            aiAnalysis: undefined,
          };
        }
        return item;
      }),
    }));
    notify('success', `Mensagem aplicada a ${updatedCount} contato(s) pendente(s).`);
  };

  const handlePreviewDraftAi = async () => {
    const base = state.draftMessage.trim();
    if (!base) {
      notify('warning', 'Digite uma mensagem base para testar a IA.');
      return;
    }
    setIsRewritingAi(true);
    try {
      const result = await requestAiRewrite({
        baseMessage: base,
        previousVariations: previousVariationsRef.current,
      });
      previousVariationsRef.current = [
        ...previousVariationsRef.current.slice(-8),
        result.rewrittenMessage,
      ];
      setDraftAiPreview(result);
    } catch (error) {
      notify(
        'error',
        error instanceof Error ? error.message : 'Erro ao testar variação com IA.'
      );
    } finally {
      setIsRewritingAi(false);
    }
  };

  const handleAddManualNumbers = (
    phones: string[],
    consent: boolean,
    message: string
  ): number => {
    let added = 0;
    let skipped = 0;

    updateState((prev) => {
      const existing = new Set(prev.queue.map((c) => c.phone));
      const additions: Contact[] = [];

      for (const phone of phones) {
        if (existing.has(phone) || prev.suppressed.includes(phone)) {
          skipped++;
          continue;
        }
        existing.add(phone);
        additions.push({
          id: crypto.randomUUID(),
          phone,
          name: '',
          message,
          consent,
          status: consent ? 'pending' : 'blocked',
        });
        added++;
      }

      return {
        ...prev,
        queue: [...prev.queue, ...additions],
      };
    });

    if (added > 0) {
      notify(
        consent ? 'success' : 'warning',
        `${added} número(s) adicionado(s) à fila${
          skipped > 0 ? ` · ${skipped} ignorado(s) por duplicidade ou supressão` : ''
        }.`
      );
    } else if (skipped > 0) {
      notify(
        'warning',
        `${skipped} número(s) ignorado(s) por já constar na fila ou lista de supressão.`
      );
    }
    return added;
  };

  const handleStartSendingCampaign = async (uncommittedPhoneText?: string) => {
    let workingQueue = [...state.queue];
    const baseDraft =
      state.draftMessage.trim() ||
      'Olá {nome}, tudo bem? Entrando em contato conforme seu cadastro.';

    if (uncommittedPhoneText) {
      const tokens = parseBulkPhoneInput(uncommittedPhoneText);
      const existing = new Set(workingQueue.map((c) => c.phone));
      const additions: Contact[] = [];
      for (const token of tokens) {
        const normalized = normalizePhone(token);
        if (
          normalized &&
          !existing.has(normalized) &&
          !state.suppressed.includes(normalized)
        ) {
          existing.add(normalized);
          additions.push({
            id: crypto.randomUUID(),
            phone: normalized,
            name: '',
            message: baseDraft,
            consent: true,
            status: 'pending',
          });
        }
      }
      if (additions.length > 0) {
        workingQueue = [...workingQueue, ...additions];
      }
    }

    const firstTarget = workingQueue.find((c) =>
      isEligibleContact(c, state.suppressed)
    );
    if (!firstTarget) {
      notify(
        'warning',
        'Adicione pelo menos um telefone válido autorizado na fila para enviar.'
      );
      return;
    }

    if (!firstTarget.message.trim() && !state.draftMessage.trim()) {
      notify('warning', 'Digite a mensagem base antes de clicar em Enviar Mensagens.');
      return;
    }

    const workingState: SenderState = {
      ...state,
      paused: false,
      draftMessage: state.draftMessage.trim() ? state.draftMessage : baseDraft,
      queue: workingQueue,
      currentId: firstTarget.id,
    };

    const readiness = evaluateDispatchReadiness(workingState, Date.now());
    if (!readiness.ready && readiness.reason) {
      updateState(() => workingState);
      notify('warning', readiness.reason);
      return;
    }

    updateState(() => workingState);
    setBatchActive(true);
    await prepareContactWithAi(
      firstTarget,
      state.rules.aiRewriteEnabled !== false,
      workingState.draftMessage
    );
  };

  const advanceToNextAfterResolution = useCallback(
    async (resolvedId: string, newStatus: 'sent' | 'skipped') => {
      const ts = Date.now();
      const target = state.queue.find((c) => c.id === resolvedId);

      if (target?.rewrittenMessage) {
        previousVariationsRef.current = [
          ...previousVariationsRef.current.slice(-8),
          target.rewrittenMessage,
        ];
      }

      const nextQueue = state.queue.map((item) =>
        item.id === resolvedId
          ? {
              ...item,
              status: newStatus,
              openedAt: item.openedAt ?? ts,
              sentAt: newStatus === 'sent' ? ts : item.sentAt,
            }
          : item
      );

      const nextLog =
        newStatus === 'sent' && target
          ? pruneOpenedLog(
              [
                ...state.openedLog,
                {
                  id: target.id,
                  phone: target.phone,
                  name: target.name,
                  time: ts,
                },
              ],
              ts
            )
          : state.openedLog;

      const nextCandidate =
        nextQueue.find((c) => isEligibleContact(c, state.suppressed)) ?? null;

      updateState((prev) => ({
        ...prev,
        queue: nextQueue,
        openedLog: nextLog,
        currentId: nextCandidate ? nextCandidate.id : null,
        nextAllowedAt:
          newStatus === 'sent' && prev.rules.useTimeGap
            ? ts + prev.rules.minGap * 1000
            : prev.nextAllowedAt,
      }));
      setNowMs(ts);

      if (!nextCandidate) {
        setBatchActive(false);
        const totalSent = nextQueue.filter((c) => c.status === 'sent').length;
        notify(
          'success',
          `Envio concluído! ${totalSent} mensagem(ns) processada(s) até o fim da fila.`
        );
        return;
      }

      await prepareContactWithAi(
        nextCandidate,
        state.rules.aiRewriteEnabled !== false,
        state.draftMessage
      );
    },
    [
      notify,
      prepareContactWithAi,
      state.draftMessage,
      state.openedLog,
      state.queue,
      state.rules.aiRewriteEnabled,
      state.suppressed,
      updateState,
    ]
  );

  const handleImportContacts = (contacts: Contact[], summary: ImportSummary) => {
    updateState((prev) => ({
      ...prev,
      queue: [...prev.queue, ...contacts],
    }));
    setLastImport(summary);
  };

  const handleQuickImportFromComposer = (
    contacts: Contact[],
    fileName: string,
    skipped: number,
    eligibleAdded: number,
    consentBlockedAdded: number
  ) => {
    const summary: ImportSummary = {
      fileName,
      added: contacts.length,
      eligibleAdded,
      consentBlockedAdded,
      skipped,
      timestamp: Date.now(),
    };
    handleImportContacts(contacts, summary);
  };

  const handleAddSingleContact = (contact: Contact) => {
    updateState((prev) => ({
      ...prev,
      queue: [...prev.queue, contact],
    }));
  };

  const handleSaveRules = (rules: OperationalRules) => {
    updateState((prev) => ({
      ...prev,
      rules,
    }));
  };

  const handleAddSuppressed = (phone: string) => {
    updateState((prev) => {
      const nextSuppressed = prev.suppressed.includes(phone)
        ? prev.suppressed
        : [...prev.suppressed, phone];
      const nextQueue = prev.queue.map((item) =>
        item.phone === phone ? { ...item, status: 'blocked' as const } : item
      );
      const currentWasBlocked = prev.queue.some(
        (item) => item.id === prev.currentId && item.phone === phone
      );
      return {
        ...prev,
        suppressed: nextSuppressed,
        queue: nextQueue,
        currentId: currentWasBlocked ? null : prev.currentId,
      };
    });
  };

  const handleRemoveSuppressed = (phone: string) => {
    updateState((prev) => ({
      ...prev,
      suppressed: prev.suppressed.filter((p) => p !== phone),
      queue: prev.queue.map((item) =>
        item.phone === phone && item.consent && item.status === 'blocked'
          ? { ...item, status: 'pending' as const }
          : item
      ),
    }));
    notify('info', 'Número removido da lista de supressão.');
  };

  const handleRemoveContact = (contactId: string) => {
    updateState((prev) => ({
      ...prev,
      queue: prev.queue.filter((item) => item.id !== contactId),
      currentId: prev.currentId === contactId ? null : prev.currentId,
    }));
  };

  const handleClearQueue = () => {
    setBatchActive(false);
    updateState((prev) => ({
      ...prev,
      queue: [],
      currentId: null,
    }));
    notify('info', 'Fila de contatos limpa.');
  };

  const handleResetAllData = () => {
    setBatchActive(false);
    const fresh = createInitialState();
    setState(fresh);
    saveSenderState(fresh);
    setLastImport(null);
    setDraftAiPreview(null);
    previousVariationsRef.current = [];
    notify('info', 'Todos os dados locais foram redefinidos.');
  };

  const handleDownloadTemplate = () => {
    const format = downloadTemplateSpreadsheet();
    notify(
      'success',
      `Arquivo modelo (${format === 'xlsx' ? 'MODELO-IMPORTACAO.xlsx' : 'MODELO-IMPORTACAO.csv'}) gerado para download.`
    );
  };

  const handleDownloadExtension = async () => {
    setIsPackagingZip(true);
    try {
      await downloadChromeExtensionZip();
      notify(
        'success',
        'Extensão Chrome (.zip) baixada! Extraia e carregue em chrome://extensions.'
      );
    } catch (error) {
      notify(
        'error',
        error instanceof Error
          ? error.message
          : 'Erro ao gerar pacote da extensão Chrome.'
      );
    } finally {
      setIsPackagingZip(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EDF3F1] px-3 py-4 text-slate-900 sm:px-6 sm:py-6">
      {/* Main Studio Window Card */}
      <div className="mx-auto max-w-[1060px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* Branded Split Header */}
        <header className="flex flex-wrap items-stretch border-b border-slate-200 bg-white">
          <div className="flex items-center gap-2 rounded-br-2xl bg-[#009988] px-5 py-3 text-white shadow-xs">
            <ChevronsRight className="h-6 w-6 shrink-0 text-white/90" />
            <div className="flex items-baseline gap-1 tracking-tight whitespace-nowrap">
              <span className="text-lg font-extrabold tracking-wide">NACIONAL</span>
              <span className="text-lg font-normal text-white/95">Sender</span>
            </div>
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-2 text-sm font-medium text-[#007a6c]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#009988]" />
              <span>Envio Assistido com IA · v1.1.0</span>
              <span className="text-slate-300">·</span>
              <span
                className={`text-xs font-semibold ${
                  state.paused ? 'text-amber-700' : 'text-[#007a6c]'
                }`}
              >
                {state.paused ? 'Fila pausada' : 'Fila ativa'}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="hidden font-mono text-xs text-slate-500 tabular-nums md:inline">
                Pendentes: {pendingCount} · Hoje: {dispatchCheck.dayCount}
              </span>
              <button
                type="button"
                disabled={isPackagingZip}
                onClick={handleDownloadExtension}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#009988] bg-white px-3 py-1.5 text-xs font-semibold text-[#007a6c] transition-colors hover:bg-[#EEF7F5] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {isPackagingZip ? 'Gerando .zip...' : 'Baixar Extensão (.zip)'}
              </button>
              <button
                type="button"
                onClick={handleTogglePaused}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  state.paused
                    ? 'bg-[#009988] text-white hover:bg-[#008274]'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {state.paused ? (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Ativar fila
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Pausar fila
                  </>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Top Radio-Style Mode Selector Strip */}
        <nav
          aria-label="Modos de operação"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-100 bg-white px-5 py-3.5 sm:px-6"
        >
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveMode(tab.id)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 transition-colors hover:text-[#007a6c] whitespace-nowrap"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                    active ? 'border-[#009988]' : 'border-slate-400'
                  }`}
                >
                  {active && <span className="h-2 w-2 rounded-full bg-[#009988]" />}
                </span>
                <Icon
                  className={`h-3.5 w-3.5 ${
                    active ? 'text-[#009988]' : 'text-slate-500'
                  }`}
                />
                <span className={active ? 'text-slate-950' : 'text-slate-600'}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-4 p-5 sm:p-6">
          {/* Inline Notification Feedback */}
          {notice && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-md border px-3.5 py-2 text-xs ${
                notice.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : notice.tone === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : notice.tone === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-slate-50 text-slate-800'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setNotice(null)}
                className="rounded p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Main Active Content */}
          {activeMode === 'numbers' && (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <StudioComposer
                    queue={state.queue}
                    suppressed={state.suppressed}
                    activeTarget={activeTarget}
                    batchActive={batchActive}
                    isRewritingAi={isRewritingAi}
                    aiRewriteEnabled={state.rules.aiRewriteEnabled !== false}
                    draftAiPreview={draftAiPreview}
                    draftMessage={state.draftMessage}
                    includeUnsubscribeFooter={Boolean(
                      state.rules.includeUnsubscribeFooter
                    )}
                    dispatchCheck={dispatchCheck}
                    showReportDrawer={showReportDrawer}
                    onChangeDraftMessage={handleChangeDraftMessage}
                    onApplyDraftToPending={handleApplyDraftToPending}
                    onPreviewDraftAi={handlePreviewDraftAi}
                    onAddManualNumbers={handleAddManualNumbers}
                    onImportContactsFromFile={handleQuickImportFromComposer}
                    onRemoveContact={handleRemoveContact}
                    onClearQueue={handleClearQueue}
                    onDownloadTemplate={handleDownloadTemplate}
                    onStartSendingCampaign={handleStartSendingCampaign}
                    onRegenerateTargetAi={(contact) =>
                      prepareContactWithAi(
                        contact,
                        true,
                        state.draftMessage
                      )
                    }
                    onUpdateTargetMessage={(contactId, rewrittenText) =>
                      updateState((prev) => ({
                        ...prev,
                        queue: prev.queue.map((c) =>
                          c.id === contactId
                            ? { ...c, rewrittenMessage: rewrittenText }
                            : c
                        ),
                      }))
                    }
                    onSendCurrentAndNext={(contact) =>
                      advanceToNextAfterResolution(contact.id, 'sent')
                    }
                    onSkipAndNext={(contact) =>
                      advanceToNextAfterResolution(contact.id, 'skipped')
                    }
                    onStopBatch={() => setBatchActive(false)}
                    onToggleReportDrawer={() => setShowReportDrawer((prev) => !prev)}
                    onNotify={notify}
                  />
                </div>

                <div className="lg:col-span-4">
                  <OptionsSidebar
                    rules={state.rules}
                    paused={state.paused}
                    queueCount={state.queue.length}
                    pendingCount={pendingCount}
                    dispatchCheck={dispatchCheck}
                    nowMs={nowMs}
                    onSaveRules={handleSaveRules}
                    onTogglePaused={handleTogglePaused}
                    onViewQueue={() => setShowReportDrawer(true)}
                    onOpenGuide={setGuideTopic}
                    onNotify={notify}
                  />
                </div>
              </div>

              {showReportDrawer && (
                <div className="border-t border-slate-200 pt-5">
                  <QueueAndReportPanel
                    queue={state.queue}
                    suppressed={state.suppressed}
                    openedLog={state.openedLog}
                    currentId={state.currentId}
                    rules={state.rules}
                    dispatchCheck={dispatchCheck}
                    stateSnapshot={state}
                    onBlockPhone={(phone) => {
                      handleAddSuppressed(phone);
                      notify(
                        'success',
                        'Número adicionado à lista de supressão e bloqueado na fila.'
                      );
                    }}
                    onRemoveContact={handleRemoveContact}
                    onClearQueue={handleClearQueue}
                    onResetAllData={handleResetAllData}
                    onNotify={notify}
                  />
                </div>
              )}
            </div>
          )}

          {activeMode === 'import' && (
            <ImportWorkspace
              queue={state.queue}
              suppressed={state.suppressed}
              lastImport={lastImport}
              onImportContacts={handleImportContacts}
              onAddSingleContact={handleAddSingleContact}
              onDownloadTemplate={handleDownloadTemplate}
              onNavigate={setActiveMode}
              onNotify={notify}
            />
          )}

          {activeMode === 'suppression' && (
            <RulesAndSuppression
              rules={state.rules}
              suppressed={state.suppressed}
              onSaveRules={handleSaveRules}
              onAddSuppressed={handleAddSuppressed}
              onRemoveSuppressed={handleRemoveSuppressed}
              onNotify={notify}
            />
          )}

          {activeMode === 'report' && (
            <QueueAndReportPanel
              queue={state.queue}
              suppressed={state.suppressed}
              openedLog={state.openedLog}
              currentId={state.currentId}
              rules={state.rules}
              dispatchCheck={dispatchCheck}
              stateSnapshot={state}
              initialSubView="queue"
              onBlockPhone={(phone) => {
                handleAddSuppressed(phone);
                notify(
                  'success',
                  'Número adicionado à lista de supressão e bloqueado na fila.'
                );
              }}
              onRemoveContact={handleRemoveContact}
              onClearQueue={handleClearQueue}
              onResetAllData={handleResetAllData}
              onNotify={notify}
            />
          )}

          {activeMode === 'extension' && (
            <ExtensionPackageView onNotify={notify} />
          )}
        </div>

        <footer className="border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-center text-[11px] text-slate-500">
          Dados locais no navegador · Use somente contatos que esperam ou autorizaram comunicações comerciais.
        </footer>
      </div>

      <GuideModal topic={guideTopic} onClose={() => setGuideTopic(null)} />
    </div>
  );
}
