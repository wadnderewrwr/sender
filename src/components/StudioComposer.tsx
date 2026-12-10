import { ChangeEvent, KeyboardEvent, useRef, useState } from 'react';
import {
  ChevronDown,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FolderInput,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Contact, DispatchCheck, QueueFilter } from '../types/sender';
import {
  buildWhatsAppUrl,
  formatPhoneDisplay,
  formatShortLocalPhone,
  interpolateMessage,
  isEligibleContact,
  normalizePhone,
  parseBulkPhoneInput,
  parseSpreadsheetFile,
  rowsToContacts,
} from '../utils/senderLogic';

interface StudioComposerProps {
  queue: Contact[];
  suppressed: string[];
  activeTarget: Contact | null;
  batchActive: boolean;
  isRewritingAi: boolean;
  aiRewriteEnabled: boolean;
  draftAiPreview: { analysis: string; rewrittenMessage: string } | null;
  draftMessage: string;
  includeUnsubscribeFooter: boolean;
  dispatchCheck: DispatchCheck;
  showReportDrawer: boolean;
  onChangeDraftMessage: (value: string) => void;
  onApplyDraftToPending: () => void;
  onPreviewDraftAi: () => void;
  onAddManualNumbers: (phones: string[], consent: boolean, message: string) => number;
  onImportContactsFromFile: (
    contacts: Contact[],
    fileName: string,
    skipped: number,
    eligibleAdded: number,
    consentBlockedAdded: number
  ) => void;
  onRemoveContact: (contactId: string) => void;
  onClearQueue: () => void;
  onDownloadTemplate: () => void;
  onStartSendingCampaign: (uncommittedPhoneText?: string) => void;
  onRegenerateTargetAi: (contact: Contact) => void;
  onUpdateTargetMessage: (contactId: string, rewrittenText: string) => void;
  onSendCurrentAndNext: (contact: Contact) => void;
  onSkipAndNext: (contact: Contact) => void;
  onStopBatch: () => void;
  onToggleReportDrawer: (filter?: QueueFilter) => void;
  onNotify: (tone: 'success' | 'warning' | 'error' | 'info', text: string) => void;
}

export function StudioComposer({
  queue,
  suppressed,
  activeTarget,
  batchActive,
  isRewritingAi,
  aiRewriteEnabled,
  draftAiPreview,
  draftMessage,
  includeUnsubscribeFooter,
  dispatchCheck,
  showReportDrawer,
  onChangeDraftMessage,
  onApplyDraftToPending,
  onPreviewDraftAi,
  onAddManualNumbers,
  onImportContactsFromFile,
  onRemoveContact,
  onClearQueue,
  onDownloadTemplate,
  onStartSendingCampaign,
  onRegenerateTargetAi,
  onUpdateTargetMessage,
  onSendCurrentAndNext,
  onSkipAndNext,
  onStopBatch,
  onToggleReportDrawer,
  onNotify,
}: StudioComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [manualConsent, setManualConsent] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);

  const visibleChips = queue.filter((c) => c.status === 'pending' || c.status === 'opened');
  const pendingEligible = queue.filter((c) => isEligibleContact(c, suppressed));
  const sentCount = queue.filter((c) => c.status === 'sent').length;
  const totalProcessable = pendingEligible.length + sentCount;

  const commitPhoneInput = (rawText: string): number => {
    const tokens = parseBulkPhoneInput(rawText);
    if (!tokens.length) return 0;

    const validPhones: string[] = [];
    let invalidCount = 0;

    for (const token of tokens) {
      const normalized = normalizePhone(token);
      if (normalized) {
        validPhones.push(normalized);
      } else {
        invalidCount++;
      }
    }

    if (!validPhones.length) {
      onNotify('error', 'Informe telefone válido com DDD (10 ou 11 dígitos) ou DDI 55.');
      return 0;
    }

    const messageToUse =
      draftMessage.trim() ||
      'Olá {nome}, tudo bem? Entrando em contato conforme seu cadastro.';

    if (!draftMessage.trim()) {
      onChangeDraftMessage(messageToUse);
    }

    const added = onAddManualNumbers(validPhones, manualConsent, messageToUse);
    setPhoneInput('');

    if (invalidCount > 0) {
      onNotify(
        'warning',
        `${validPhones.length} número(s) válido(s); ${invalidCount} ignorado(s) por formato inválido.`
      );
    }
    return added;
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
      e.preventDefault();
      if (phoneInput.trim()) {
        commitPhoneInput(phoneInput);
      }
    }
  };

  const handleQuickExcelImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseSpreadsheetFile(file);
      const result = rowsToContacts(rows, queue, suppressed);
      onImportContactsFromFile(
        result.out,
        file.name,
        result.skipped,
        result.eligibleAdded,
        result.consentBlockedAdded
      );
      if (result.out.length > 0 && !draftMessage.trim()) {
        onChangeDraftMessage(result.out[0].message);
      }
      onNotify(
        'success',
        `${result.added} adicionados; ${result.skipped} ignorados por duplicidade, dados inválidos ou supressão.`
      );
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Erro ao importar planilha.'
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleCopyDraft = async () => {
    const textToCopy = activeTarget
      ? interpolateMessage(activeTarget, includeUnsubscribeFooter)
      : draftMessage;
    if (!textToCopy.trim()) {
      onNotify('warning', 'Nenhuma mensagem digitada para copiar.');
      return;
    }
    try {
      await navigator.clipboard.writeText(textToCopy);
      onNotify('success', 'Mensagem copiada para a área de transferência.');
    } catch {
      onNotify('warning', 'Não foi possível copiar automaticamente.');
    }
  };

  const insertVariable = (token: '{nome}' | '{telefone}') => {
    const separator =
      draftMessage && !draftMessage.endsWith(' ') && !draftMessage.endsWith('\n') ? ' ' : '';
    onChangeDraftMessage(`${draftMessage}${separator}${token}`);
  };

  const handleStartClick = () => {
    const raw = phoneInput.trim();
    if (raw) {
      setPhoneInput('');
    }
    onStartSendingCampaign(raw || undefined);
  };

  const isWaitingGap = dispatchCheck.waitSeconds > 0;
  const targetMessageValue = activeTarget
    ? activeTarget.rewrittenMessage ?? activeTarget.message
    : '';
  const targetWaUrl = activeTarget
    ? buildWhatsAppUrl(activeTarget, includeUnsubscribeFooter)
    : '#';

  return (
    <div className="space-y-4">
      {/* Fieldset 1: Enter numbers / queue chips */}
      <div className="relative rounded-md border border-slate-300 bg-white px-3.5 pb-2.5 pt-4">
        <span className="absolute -top-2.5 left-3 bg-white px-1.5 text-[13px] font-semibold text-slate-800">
          Inserir números para envio
        </span>

        <div className="flex max-h-36 min-h-[100px] flex-wrap content-start items-center gap-1.5 overflow-y-auto pb-2">
          {/* Country Code Pill */}
          <div className="inline-flex h-7 items-center gap-1.5 rounded border border-slate-300 bg-slate-50 px-2 text-xs font-medium text-slate-700 select-none">
            <span aria-hidden="true" className="text-sm leading-none">
              🇧🇷
            </span>
            <span className="font-mono">+55</span>
          </div>

          {/* Contact Chips */}
          {visibleChips.map((contact) => {
            const eligible = isEligibleContact(contact, suppressed);
            const isTarget = activeTarget?.id === contact.id;
            return (
              <span
                key={contact.id}
                title={`${contact.name || 'Contato'} · ${formatPhoneDisplay(contact.phone)}`}
                className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 font-mono text-xs tabular-nums ${
                  isTarget
                    ? 'border-[#009988] bg-[#E3F5F2] font-semibold text-[#005f54]'
                    : eligible
                      ? 'border-[#84CBC1] bg-[#F4FBF9] text-slate-800'
                      : 'border-red-300 bg-red-50 text-red-800'
                }`}
              >
                <span>{formatShortLocalPhone(contact.phone)}</span>
                {contact.name && (
                  <span className="max-w-[90px] truncate font-sans text-[11px] text-slate-500">
                    {contact.name}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remover ${contact.phone}`}
                  onClick={() => onRemoveContact(contact.id)}
                  className="rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}

          {/* Inline Input */}
          <input
            type="text"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              if (phoneInput.trim()) commitPhoneInput(phoneInput);
            }}
            placeholder={
              visibleChips.length === 0
                ? 'Digite DDD + número e tecle Enter (ou cole separados por vírgula)'
                : 'Adicionar mais...'
            }
            className="h-7 min-w-[180px] flex-1 bg-transparent px-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        {/* Consent check + Bottom Toolbar */}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onDownloadTemplate}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#007a6c] hover:text-[#005f54] hover:underline"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Modelo Excel
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
              <input
                type="checkbox"
                checked={manualConsent}
                onChange={(e) => setManualConsent(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-[#009988]"
              />
              Opt-in autorizado
            </label>
          </div>

          <div className="flex items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleQuickExcelImport}
              className="hidden"
              id="composer-excel-input"
            />
            <label
              htmlFor="composer-excel-input"
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#007a6c] hover:text-[#005f54] hover:underline"
            >
              <FolderInput className="h-3.5 w-3.5" />
              Importar Excel / CSV
            </label>

            {queue.length > 0 &&
              (confirmClear ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClearQueue();
                      setConfirmClear(false);
                    }}
                    className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-700"
                  >
                    Limpar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50"
                  >
                    Não
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  title="Limpar fila"
                  onClick={() => setConfirmClear(true)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Fieldset 2: Base Message */}
      <div className="relative rounded-md border border-slate-300 bg-white px-3.5 pb-2 pt-4">
        <span className="absolute -top-2.5 left-3 bg-white px-1.5 text-[13px] font-semibold text-slate-800">
          Mensagem base
        </span>

        <textarea
          rows={4}
          value={draftMessage}
          onChange={(e) => onChangeDraftMessage(e.target.value)}
          placeholder={'Boa tarde! Tudo bem?\nOlá {nome}, confirmando o seu atendimento.'}
          className="w-full resize-y bg-transparent font-mono text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none"
        />

        {includeUnsubscribeFooter && (
          <p className="mt-1 border-t border-dashed border-slate-200 pt-1.5 text-[11px] text-slate-500">
            Rodapé LGPD ativo:{' '}
            <span className="italic">
              &ldquo;Caso não deseje mais receber nossas mensagens, responda SAIR.&rdquo;
            </span>
          </p>
        )}

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => insertVariable('{nome}')}
              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:border-[#009988] hover:text-[#007a6c]"
            >
              +{'{nome}'}
            </button>
            <button
              type="button"
              onClick={() => insertVariable('{telefone}')}
              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:border-[#009988] hover:text-[#007a6c]"
            >
              +{'{telefone}'}
            </button>
            {visibleChips.length > 0 && draftMessage.trim() && (
              <button
                type="button"
                onClick={onApplyDraftToPending}
                className="ml-1 text-[11px] font-medium text-[#007a6c] hover:underline"
              >
                Aplicar aos pendentes
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isRewritingAi || !draftMessage.trim()}
              onClick={onPreviewDraftAi}
              className="inline-flex items-center gap-1 rounded border border-[#84CBC1] bg-[#F4FBF9] px-2 py-0.5 text-[11px] font-semibold text-[#007a6c] hover:bg-[#E4F4F1] disabled:opacity-45"
            >
              {isRewritingAi && !batchActive ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              Testar variação IA
            </button>
            <button
              type="button"
              title="Copiar mensagem"
              onClick={handleCopyDraft}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <Copy className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="Limpar mensagem"
              onClick={() => onChangeDraftMessage('')}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Draft AI Test Preview (when not in active batch) */}
      {draftAiPreview && !batchActive && (
        <div className="rounded-md border border-[#BCE0D9] bg-[#F4FBF9] p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#007a6c]">
              <Sparkles className="h-3.5 w-3.5" />
              Prévia gerada pela IA
            </span>
            <button
              type="button"
              onClick={onPreviewDraftAi}
              disabled={isRewritingAi}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#007a6c] hover:underline"
            >
              <RefreshCw className="h-3 w-3" />
              Gerar outra
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">{draftAiPreview.analysis}</p>
          <p className="mt-2 whitespace-pre-wrap rounded border border-[#D3ECE7] bg-white p-2.5 font-mono text-xs text-slate-800">
            {draftAiPreview.rewrittenMessage}
          </p>
        </div>
      )}

      {/* Active Sequential AI Dispatch Card */}
      {batchActive && (isRewritingAi || activeTarget) && (
        <div className="rounded-lg border border-[#009988] bg-[#F4FBF9] p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D3ECE7] pb-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#009988]" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  {activeTarget
                    ? `Envio ${sentCount + 1} de ${totalProcessable} · ${
                        activeTarget.name || formatPhoneDisplay(activeTarget.phone)
                      }`
                    : 'Preparando próximo cliente com IA...'}
                </p>
                {activeTarget && (
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {formatPhoneDisplay(activeTarget.phone)} · Restam {pendingEligible.length} na fila
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onStopBatch}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              Parar sequência
            </button>
          </div>

          {isRewritingAi ? (
            <div className="flex items-center gap-2.5 py-5 text-xs font-medium text-[#007a6c]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                IA analisando o texto e criando uma nova forma sem perder o sentido para este cliente...
              </span>
            </div>
          ) : (
            activeTarget && (
              <div className="mt-3 space-y-3">
                {aiRewriteEnabled && activeTarget.aiAnalysis && (
                  <p className="text-[11px] text-slate-600">
                    <strong className="text-[#007a6c]">Análise da IA:</strong>{' '}
                    {activeTarget.aiAnalysis}
                  </p>
                )}

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700">
                      {aiRewriteEnabled
                        ? 'Texto adaptado pela IA para este cliente:'
                        : 'Texto para envio:'}
                    </span>
                    {aiRewriteEnabled && (
                      <button
                        type="button"
                        onClick={() => onRegenerateTargetAi(activeTarget)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#007a6c] hover:underline"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Mudar forma novamente
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={targetMessageValue}
                    onChange={(e) =>
                      onUpdateTargetMessage(activeTarget.id, e.target.value)
                    }
                    className="w-full rounded-md border border-[#BCE0D9] bg-white p-2.5 font-mono text-xs leading-relaxed text-slate-900 focus:border-[#009988] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {isWaitingGap ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-2 rounded-md bg-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 tabular-nums"
                    >
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Aguarde {dispatchCheck.waitSeconds}s para o próximo envio...
                    </button>
                  ) : (
                    <a
                      href={targetWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onSendCurrentAndNext(activeTarget)}
                      className="inline-flex items-center gap-2 rounded-md bg-[#009988] px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#008274]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {pendingEligible.length > 1
                        ? 'Enviar no WhatsApp e Preparar Próximo →'
                        : 'Enviar Último no WhatsApp e Concluir'}
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onSkipAndNext(activeTarget)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    Pular e ir para próximo
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* Primary Action Row: Enviar Mensagens + Relatório da fila */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isRewritingAi}
            onClick={handleStartClick}
            className="inline-flex items-center gap-2 rounded-md bg-[#009988] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#008274] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" />
            {batchActive ? 'Avançar / Reanalisar IA' : 'Enviar Mensagens'}
          </button>

          <button
            type="button"
            onClick={() => onToggleReportDrawer()}
            className={`inline-flex items-center gap-1.5 rounded-md border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              showReportDrawer
                ? 'border-[#009988] bg-[#EEF7F5] text-[#007a6c]'
                : 'border-[#009988] bg-white text-[#007a6c] hover:bg-[#EEF7F5]'
            }`}
          >
            Relatório da fila
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                showReportDrawer ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {pendingEligible.length} pendente(s) · {sentCount} enviado(s)
        </span>
      </div>
    </div>
  );
}
