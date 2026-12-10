import { ChangeEvent, DragEvent, FormEvent, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Upload,
} from 'lucide-react';
import { Contact, ImportSummary, WorkspaceSection } from '../types/sender';
import {
  formatPhoneDisplay,
  formatTimeStamp,
  isPositiveConsent,
  normalizePhone,
  parseSpreadsheetFile,
  rowsToContacts,
} from '../utils/senderLogic';

interface ImportWorkspaceProps {
  queue: Contact[];
  suppressed: string[];
  lastImport: ImportSummary | null;
  onImportContacts: (contacts: Contact[], summary: ImportSummary) => void;
  onAddSingleContact: (contact: Contact) => void;
  onDownloadTemplate: () => void;
  onNavigate: (section: WorkspaceSection) => void;
  onNotify: (tone: 'success' | 'warning' | 'error' | 'info', text: string) => void;
}

export function ImportWorkspace({
  queue,
  suppressed,
  lastImport,
  onImportContacts,
  onAddSingleContact,
  onDownloadTemplate,
  onNavigate,
  onNotify,
}: ImportWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  // Single contact manual entry form
  const [manualPhone, setManualPhone] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualMessage, setManualMessage] = useState('');
  const [manualConsent, setManualConsent] = useState('SIM');

  const processFile = async (file: File) => {
    setIsImporting(true);
    try {
      const rows = await parseSpreadsheetFile(file);
      const result = rowsToContacts(rows, queue, suppressed);

      const summary: ImportSummary = {
        fileName: file.name,
        added: result.added,
        eligibleAdded: result.eligibleAdded,
        consentBlockedAdded: result.consentBlockedAdded,
        skipped: result.skipped,
        timestamp: Date.now(),
      };

      onImportContacts(result.out, summary);
      onNotify(
        'success',
        `${result.added} adicionados; ${result.skipped} ignorados por duplicidade, dados inválidos ou supressão. Contatos sem autorização ficam bloqueados.`
      );
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Falha ao processar a planilha.';
      onNotify('error', message);
    } finally {
      setIsImporting(false);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (file) {
      setSelectedFile(file);
    }
  };

  const handleManualSubmit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizePhone(manualPhone);
    if (!normalized) {
      onNotify('error', 'Informe um telefone válido com DDD (10 ou 11 dígitos) ou DDI 55.');
      return;
    }
    const trimmedMsg = manualMessage.trim();
    if (!trimmedMsg) {
      onNotify('error', 'Digite a mensagem do contato.');
      return;
    }
    if (suppressed.includes(normalized)) {
      onNotify('warning', `O número ${formatPhoneDisplay(normalized)} está na lista de supressão.`);
      return;
    }
    if (queue.some((c) => c.phone === normalized)) {
      onNotify('warning', `O número ${formatPhoneDisplay(normalized)} já consta na fila atual.`);
      return;
    }

    const consent = isPositiveConsent(manualConsent);
    const contact: Contact = {
      id: crypto.randomUUID(),
      phone: normalized,
      name: manualName.trim(),
      message: trimmedMsg,
      consent,
      status: consent ? 'pending' : 'blocked',
    };

    onAddSingleContact(contact);
    setManualPhone('');
    setManualName('');
    setManualMessage('');
    setManualConsent('SIM');
    onNotify(
      consent ? 'success' : 'warning',
      consent
        ? `Contato ${formatPhoneDisplay(normalized)} adicionado à fila.`
        : `Contato ${formatPhoneDisplay(normalized)} adicionado como bloqueado por falta de autorização.`
    );
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Spreadsheet Importer */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Importar Excel / CSV
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Suporta arquivos <span className="font-mono">.xlsx</span>,{' '}
                <span className="font-mono">.xls</span> e{' '}
                <span className="font-mono">.csv</span> com separador vírgula ou ponto e vírgula.
              </p>
            </div>
            <button
              type="button"
              onClick={onDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar MODELO-IMPORTACAO.xlsx
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-4 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-[#009988] bg-[#009988]/5'
                : 'border-slate-300 bg-slate-50/70'
            }`}
          >
            <FileSpreadsheet className="mx-auto h-8 w-8 text-[#009988]" />
            <p className="mt-2 text-sm font-medium text-slate-800">
              {selectedFile
                ? selectedFile.name
                : 'Arraste a planilha revisada aqui ou selecione um arquivo'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB prontos para importação`
                : 'A leitura ocorre 100% localmente no navegador, sem envio para servidores.'}
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
              id="spreadsheet-file-input"
            />

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <label
                htmlFor="spreadsheet-file-input"
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Selecionar arquivo
              </label>

              <button
                type="button"
                disabled={!selectedFile || isImporting}
                onClick={() => selectedFile && processFile(selectedFile)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#009988] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008274] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Upload className="h-3.5 w-3.5" />
                {isImporting ? 'Processando...' : 'Importar contatos'}
              </button>
            </div>
          </div>

          {lastImport && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#009988]" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Última importação: {lastImport.fileName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                      {lastImport.added} adicionados ({lastImport.eligibleAdded} liberados,{' '}
                      {lastImport.consentBlockedAdded} bloqueados sem autorização) ·{' '}
                      {lastImport.skipped} ignorados
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {formatTimeStamp(lastImport.timestamp)}
                </span>
              </div>
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('numbers')}
                  className="text-xs font-semibold text-[#007a6c] hover:underline"
                >
                  Voltar para Números / Fila →
                </button>
              </div>
            </div>
          )}

          {/* Column Rules Reference */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Estrutura esperada da planilha
            </h3>
            <div className="mt-2.5 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="px-3 py-2">Coluna</th>
                    <th className="px-3 py-2">Cabeçalhos aceitos</th>
                    <th className="px-3 py-2">Regra</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="px-3 py-2 font-semibold">telefone *</td>
                    <td className="px-3 py-2 font-mono text-[11px]">
                      telefone, celular, whatsapp, phone, mobile, numero, contato
                    </td>
                    <td className="px-3 py-2">10–11 dígitos (DDD+número) ou DDI 55.</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-semibold">mensagem *</td>
                    <td className="px-3 py-2 font-mono text-[11px]">
                      mensagem, message, texto
                    </td>
                    <td className="px-3 py-2">
                      Aceita variáveis <span className="font-mono">{'{nome}'}</span> e{' '}
                      <span className="font-mono">{'{telefone}'}</span>.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-semibold">consentimento *</td>
                    <td className="px-3 py-2 font-mono text-[11px]">
                      consentimento, consent, optin, autorizacao
                    </td>
                    <td className="px-3 py-2">
                      Somente <span className="font-mono">SIM, S, TRUE, 1, YES, OPTIN, OPT-IN, AUTORIZADO</span> liberam.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-medium text-slate-600">nome (opcional)</td>
                    <td className="px-3 py-2 font-mono text-[11px]">
                      nome, name, cliente, empresa
                    </td>
                    <td className="px-3 py-2">Usado na saudação e variável {'{nome}'}.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Manual Single Contact Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Adicionar contato avulso
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Aplica as mesmas validações de telefone, supressão e consentimento da importação.
            </p>
          </div>

          <form onSubmit={handleManualSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Telefone com DDD *
              </label>
              <input
                type="text"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                placeholder="Ex.: 11999990001 ou 5511999990001"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#009988] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nome ou empresa (opcional)
              </label>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Ex.: Mariana Costa"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#009988] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Declaração de consentimento *
              </label>
              <select
                value={manualConsent}
                onChange={(e) => setManualConsent(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#009988] focus:outline-none"
              >
                <option value="SIM">SIM — Autorizou contato comercial</option>
                <option value="AUTORIZADO">AUTORIZADO — Opt-in confirmado</option>
                <option value="NAO">NÃO — Sem autorização (entra bloqueado)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Mensagem *
              </label>
              <textarea
                rows={4}
                value={manualMessage}
                onChange={(e) => setManualMessage(e.target.value)}
                placeholder="Olá {nome}, tudo bem? Conforme seu cadastro..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#009988] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Variáveis disponíveis: <span className="font-mono">{'{nome}'}</span> e{' '}
                <span className="font-mono">{'{telefone}'}</span>.
              </p>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#009988] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008274]"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar à fila
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
