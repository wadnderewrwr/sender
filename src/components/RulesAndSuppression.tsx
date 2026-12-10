import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Ban, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { OperationalRules } from '../types/sender';
import {
  DEFAULT_RULES,
  formatPhoneDisplay,
  isValidRules,
  normalizePhone,
} from '../utils/senderLogic';

interface RulesAndSuppressionProps {
  rules: OperationalRules;
  suppressed: string[];
  onSaveRules: (rules: OperationalRules) => void;
  onAddSuppressed: (phone: string) => void;
  onRemoveSuppressed: (phone: string) => void;
  onNotify: (tone: 'success' | 'warning' | 'error' | 'info', text: string) => void;
}

export function RulesAndSuppression({
  rules,
  suppressed,
  onSaveRules,
  onAddSuppressed,
  onRemoveSuppressed,
  onNotify,
}: RulesAndSuppressionProps) {
  const [draft, setDraft] = useState<OperationalRules>(rules);
  const [blockInput, setBlockInput] = useState('');
  const [filterTerm, setFilterTerm] = useState('');

  useEffect(() => {
    setDraft(rules);
  }, [rules]);

  const rulesAreValid = useMemo(() => isValidRules(draft), [draft]);

  const filteredSuppressed = useMemo(() => {
    const q = filterTerm.trim().toLowerCase();
    if (!q) return suppressed;
    return suppressed.filter(
      (phone) =>
        phone.includes(q) || formatPhoneDisplay(phone).toLowerCase().includes(q)
    );
  }, [suppressed, filterTerm]);

  const handleSaveRules = (event: FormEvent) => {
    event.preventDefault();
    if (!isValidRules(draft)) {
      onNotify('error', 'Regras inválidas. Confira os intervalos, limites e horários.');
      return;
    }
    onSaveRules(draft);
    onNotify('success', 'Regras operacionais salvas.');
  };

  const handleResetDefaults = () => {
    setDraft({ ...DEFAULT_RULES });
    onSaveRules({ ...DEFAULT_RULES });
    onNotify('info', 'Regras restauradas para os controles padrão (180s, 5/h, 20/dia, 08:00–17:30).');
  };

  const handleBlockSubmit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizePhone(blockInput);
    if (!normalized) {
      onNotify('error', 'Informe um telefone válido com DDD.');
      return;
    }
    if (suppressed.includes(normalized)) {
      onNotify('info', `O número ${formatPhoneDisplay(normalized)} já está na lista de supressão.`);
      setBlockInput('');
      return;
    }
    onAddSuppressed(normalized);
    setBlockInput('');
    onNotify(
      'success',
      `Número ${formatPhoneDisplay(normalized)} adicionado à lista de supressão e bloqueado na fila.`
    );
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Operational Guardrails */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Travas rígidas operacionais
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Controles internos de ritmo, volume e janela permitida.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar padrão
          </button>
        </div>

        <form onSubmit={handleSaveRules} className="mt-4 space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Intervalo mínimo (seg.)
              </label>
              <input
                type="number"
                min={5}
                max={3600}
                value={draft.minGap}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, minGap: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none"
              />
              <span className="mt-1 block text-[11px] text-slate-400">5 a 3600 seg.</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Máximo por hora
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={draft.hourCap}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, hourCap: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none"
              />
              <span className="mt-1 block text-[11px] text-slate-400">1 a 200 aberturas</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Máximo por dia
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={draft.dayCap}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, dayCap: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none"
              />
              <span className="mt-1 block text-[11px] text-slate-400">1 a 500 aberturas</span>
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Início permitido
              </label>
              <input
                type="time"
                value={draft.startTime}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, startTime: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Fim permitido
              </label>
              <input
                type="time"
                value={draft.endTime}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, endTime: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-[#009988] focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={draft.weekdays}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, weekdays: e.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300 accent-[#009988]"
            />
            Somente segunda a sexta-feira
          </label>

          {!rulesAreValid && (
            <p className="text-xs font-medium text-red-700">
              Confira os valores: o máximo por hora não pode superar o máximo por dia e o horário de início deve ser anterior ao de fim.
            </p>
          )}

          <button
            type="submit"
            disabled={!rulesAreValid}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#009988] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008274] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" />
            Salvar regras
          </button>

          <p className="border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500">
            Esses controles são configurações internas de organização e não são limites oficiais do WhatsApp, não garantem ausência de bloqueios e não devem ser usados para contornar sistemas de proteção ou políticas da plataforma.
          </p>
        </form>
      </section>

      {/* Suppression List */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Lista de supressão ({suppressed.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Respeite pedidos de descadastro e cadastre imediatamente números que não devem receber novas abordagens.
          </p>
        </div>

        <form onSubmit={handleBlockSubmit} className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            value={blockInput}
            onChange={(e) => setBlockInput(e.target.value)}
            placeholder="Telefone com DDD / código do país"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#009988] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Ban className="h-3.5 w-3.5" />
            Bloquear
          </button>
        </form>

        <div className="mt-4">
          {suppressed.length > 0 && (
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filterTerm}
                onChange={(e) => setFilterTerm(e.target.value)}
                placeholder="Filtrar números bloqueados..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#009988] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {filteredSuppressed.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
              {suppressed.length === 0
                ? 'Nenhum número bloqueado na lista de supressão.'
                : 'Nenhum número encontrado para esse filtro.'}
            </div>
          ) : (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {filteredSuppressed.map((phone) => (
                <li
                  key={phone}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatPhoneDisplay(phone)}
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-slate-400 tabular-nums">
                      {phone}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSuppressed(phone)}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remover
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
