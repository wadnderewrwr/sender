import { useEffect, useState } from 'react';
import {
  ChevronDown,
  HelpCircle,
  Info,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { DispatchCheck, OperationalRules } from '../types/sender';
import { isValidRules, isWithinWindow } from '../utils/senderLogic';

interface OptionsSidebarProps {
  rules: OperationalRules;
  paused: boolean;
  queueCount: number;
  pendingCount: number;
  dispatchCheck: DispatchCheck;
  nowMs: number;
  onSaveRules: (rules: OperationalRules) => void;
  onTogglePaused: () => void;
  onViewQueue: () => void;
  onOpenGuide: (topic: 'howto' | 'consent' | 'limits') => void;
  onNotify: (tone: 'success' | 'warning' | 'error' | 'info', text: string) => void;
}

export function OptionsSidebar({
  rules,
  paused,
  queueCount,
  pendingCount,
  dispatchCheck,
  nowMs,
  onSaveRules,
  onTogglePaused,
  onViewQueue,
  onOpenGuide,
  onNotify,
}: OptionsSidebarProps) {
  const [draft, setDraft] = useState<OperationalRules>(rules);

  useEffect(() => {
    setDraft(rules);
  }, [rules]);

  const rulesDirty =
    draft.minGap !== rules.minGap ||
    draft.hourCap !== rules.hourCap ||
    draft.dayCap !== rules.dayCap ||
    draft.startTime !== rules.startTime ||
    draft.endTime !== rules.endTime ||
    draft.weekdays !== rules.weekdays ||
    Boolean(draft.includeUnsubscribeFooter) !== Boolean(rules.includeUnsubscribeFooter) ||
    Boolean(draft.aiRewriteEnabled) !== Boolean(rules.aiRewriteEnabled) ||
    Boolean(draft.useTimeGap) !== Boolean(rules.useTimeGap) ||
    Boolean(draft.useCaps) !== Boolean(rules.useCaps) ||
    Boolean(draft.useTimeWindow) !== Boolean(rules.useTimeWindow);

  const valid = isValidRules(draft);
  const withinWindow = isWithinWindow(rules, nowMs);

  const updateToggleImmediate = (patch: Partial<OperationalRules>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (isValidRules(next)) {
      onSaveRules(next);
    }
  };

  const handleSave = () => {
    if (!isValidRules(draft)) {
      onNotify(
        'error',
        'Regras inválidas. Confira intervalo (5–3600s), limites (hora ≤ dia) e horários.'
      );
      return;
    }
    onSaveRules(draft);
    onNotify('success', 'Opções e travas salvas.');
  };

  return (
    <div className="space-y-3">
      {/* Mint-tinted More Options Panel matching Prime Sender */}
      <div className="rounded-lg border border-[#D3ECE7] bg-[#EEF7F5] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-slate-900">Mais Opções e IA</h2>
          <span className="font-mono text-[11px] font-medium text-[#007a6c] tabular-nums">
            {dispatchCheck.waitSeconds > 0
              ? `Aguarde ${dispatchCheck.waitSeconds}s`
              : withinWindow
                ? 'Liberado'
                : 'Fora horário'}
          </span>
        </div>

        <div className="mt-3 space-y-2.5 text-xs text-slate-800">
          {/* AI Text Rewriter Toggle */}
          <div className="rounded-md border border-[#BCE0D9] bg-white px-2.5 py-2">
            <label className="flex cursor-pointer items-center justify-between gap-2 font-semibold text-[#007a6c]">
              <span className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={draft.aiRewriteEnabled !== false}
                  onChange={(e) =>
                    updateToggleImmediate({ aiRewriteEnabled: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-400 accent-[#009988]"
                />
                <Sparkles className="h-3.5 w-3.5" />
                <span>IA de Texto (variar por cliente)</span>
              </span>
            </label>
            <p className="mt-1 pl-5 text-[11px] leading-snug text-slate-500">
              Analisa a mensagem e muda as palavras sem perder o sentido a cada envio.
            </p>
          </div>

          {/* Optional Min gap */}
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={Boolean(draft.useTimeGap)}
                onChange={(e) =>
                  updateToggleImmediate({ useTimeGap: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-400 accent-[#009988]"
              />
              <span>Intervalo entre envios (seg.)</span>
            </label>
            <input
              type="number"
              min={5}
              max={3600}
              disabled={!draft.useTimeGap}
              value={draft.minGap}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, minGap: Number(e.target.value) }))
              }
              className="w-16 rounded border border-[#BCE0D9] bg-white px-2 py-0.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none disabled:opacity-50"
            />
          </div>

          {/* Optional Hour / Day caps */}
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={Boolean(draft.useCaps)}
                onChange={(e) =>
                  updateToggleImmediate({ useCaps: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-400 accent-[#009988]"
              />
              <span>Limite hora / dia</span>
            </label>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={200}
                disabled={!draft.useCaps}
                value={draft.hourCap}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, hourCap: Number(e.target.value) }))
                }
                title="Máximo por hora"
                className="w-12 rounded border border-[#BCE0D9] bg-white px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none disabled:opacity-50"
              />
              <span className="text-slate-400">/</span>
              <input
                type="number"
                min={1}
                max={500}
                disabled={!draft.useCaps}
                value={draft.dayCap}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, dayCap: Number(e.target.value) }))
                }
                title="Máximo por dia"
                className="w-12 rounded border border-[#BCE0D9] bg-white px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>

          {/* Optional Time window */}
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={Boolean(draft.useTimeWindow)}
                onChange={(e) =>
                  updateToggleImmediate({ useTimeWindow: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-400 accent-[#009988]"
              />
              <span>Restringir horário</span>
            </label>
            <div className="flex items-center gap-1">
              <input
                type="time"
                disabled={!draft.useTimeWindow}
                value={draft.startTime}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, startTime: e.target.value }))
                }
                className="rounded border border-[#BCE0D9] bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none disabled:opacity-50"
              />
              <span className="text-slate-400">–</span>
              <input
                type="time"
                disabled={!draft.useTimeWindow}
                value={draft.endTime}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, endTime: e.target.value }))
                }
                className="rounded border border-[#BCE0D9] bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>

          {draft.useTimeWindow && (
            <label className="flex cursor-pointer items-center gap-2 pl-5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={draft.weekdays}
                onChange={(e) =>
                  updateToggleImmediate({ weekdays: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-400 accent-[#009988]"
              />
              <span>Somente segunda a sexta</span>
            </label>
          )}

          {/* LGPD Unsubscribe footer */}
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={Boolean(draft.includeUnsubscribeFooter)}
                onChange={(e) =>
                  updateToggleImmediate({ includeUnsubscribeFooter: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-400 accent-[#009988]"
              />
              <span>Rodapé de descadastro</span>
            </label>
            <button
              type="button"
              title="Adiciona automaticamente aviso para responder SAIR caso não deseje mais mensagens."
              onClick={() => onOpenGuide('consent')}
              className="text-slate-400 hover:text-[#007a6c]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </div>

          {!valid && (
            <p className="text-[11px] font-medium text-red-700">
              Confira limites (hora ≤ dia) e horário inicial menor que final.
            </p>
          )}

          {rulesDirty && (
            <button
              type="button"
              disabled={!valid}
              onClick={handleSave}
              className="w-full rounded-md bg-[#009988] py-1.5 text-xs font-semibold text-white hover:bg-[#008274] disabled:opacity-45"
            >
              Salvar alterações nas travas
            </button>
          )}
        </div>

        {/* Two Outlined Action Buttons matching Prime Sender */}
        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            onClick={onViewQueue}
            className="flex w-full items-center justify-between rounded-md border border-[#009988] bg-white px-3.5 py-2 text-xs font-semibold text-[#007a6c] shadow-2xs transition-colors hover:bg-[#E4F4F1]"
          >
            <span>Ver fila de contatos ({queueCount})</span>
            <ChevronDown className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePaused}
            className="flex w-full items-center justify-between rounded-md border border-[#009988] bg-white px-3.5 py-2 text-xs font-semibold text-[#007a6c] shadow-2xs transition-colors hover:bg-[#E4F4F1]"
          >
            <span className="inline-flex items-center gap-1.5">
              {paused ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Ativar fila ({pendingCount} pendentes)
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pausar fila
                </>
              )}
            </span>
            <span className="font-mono text-[11px] uppercase">
              {paused ? 'Pausada' : 'Ativa'}
            </span>
          </button>
        </div>
      </div>

      {/* Info Links */}
      <div className="space-y-1.5 px-1 text-xs">
        <button
          type="button"
          onClick={() => onOpenGuide('howto')}
          className="flex items-center gap-1.5 text-[#007a6c] hover:underline"
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>Como funciona o envio com IA?</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenGuide('consent')}
          className="flex items-center gap-1.5 text-[#007a6c] hover:underline"
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>Regras de autorização (Opt-in / LGPD)</span>
        </button>
      </div>
    </div>
  );
}
