import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  FolderOpen,
  Puzzle,
  ShieldCheck,
} from 'lucide-react';
import {
  downloadChromeExtensionZip,
  EXTENSION_FILES_LIST,
} from '../utils/extensionPackager';

interface ExtensionPackageViewProps {
  onNotify: (tone: 'success' | 'warning' | 'error' | 'info', text: string) => void;
}

export function ExtensionPackageView({ onNotify }: ExtensionPackageViewProps) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await downloadChromeExtensionZip();
      onNotify(
        'success',
        'Pacote Nacional-Sender-Assistido-v1.1.0.zip baixado. Descompacte e carregue em chrome://extensions.'
      );
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error
          ? error.message
          : 'Não foi possível gerar o pacote da extensão.'
      );
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left: Download & Installation Steps */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#009988]/10 text-[#007a6c]">
              <Puzzle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Extensão Google Chrome (Manifest V3)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Gera o pacote completo pronto para carregar sem compactação no Chrome ou Edge.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isDownloading}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-md bg-[#009988] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#008274] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            {isDownloading ? 'Gerando .zip...' : 'Baixar Extensão (.zip)'}
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Como instalar no Google Chrome
            </h3>
            <ol className="mt-2.5 space-y-2 text-xs text-slate-700">
              <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#009988] font-mono text-[11px] font-semibold text-white">
                  1
                </span>
                <span>
                  Clique em <strong>Baixar Extensão (.zip)</strong> acima e extraia o arquivo{' '}
                  <span className="font-mono text-slate-900">
                    Nacional-Sender-Assistido-v1.1.0.zip
                  </span>{' '}
                  em uma pasta no seu computador.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#009988] font-mono text-[11px] font-semibold text-white">
                  2
                </span>
                <span>
                  Abra uma nova guia no Chrome e acesse{' '}
                  <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-900">
                    chrome://extensions
                  </span>
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#009988] font-mono text-[11px] font-semibold text-white">
                  3
                </span>
                <span>
                  No canto superior direito da tela, ative a chave{' '}
                  <strong>Modo do desenvolvedor</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#009988] font-mono text-[11px] font-semibold text-white">
                  4
                </span>
                <span>
                  Clique em <strong>Carregar sem compactação</strong> e selecione a pasta{' '}
                  <span className="inline-flex items-center gap-1 font-mono text-slate-900">
                    <FolderOpen className="h-3.5 w-3.5 text-[#007a6c]" />
                    Nacional-Sender
                  </span>{' '}
                  que foi extraída.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#009988] font-mono text-[11px] font-semibold text-white">
                  5
                </span>
                <span>
                  Fixe o ícone <strong>&raquo;</strong> na barra do navegador para abrir o popup com o visual Nacional Sender sempre que precisar.
                </span>
              </li>
            </ol>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#007a6c]" />
            <span>
              A extensão utiliza exclusivamente a permissão{' '}
              <span className="font-mono">storage</span> do Manifest V3, armazena a fila em{' '}
              <span className="font-mono">chrome.storage.local</span> e não injeta scripts na página do WhatsApp Web.
            </span>
          </div>
        </div>
      </section>

      {/* Right: Bundled Files Manifest */}
      <section className="rounded-xl border border-[#D3ECE7] bg-[#EEF7F5] p-5 lg:col-span-5">
        <div className="border-b border-[#D3ECE7] pb-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            Arquivos incluídos no pacote MV3
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Estrutura completa pronta para o Chrome Web Store ou uso corporativo local.
          </p>
        </div>

        <ul className="mt-3.5 space-y-2">
          {EXTENSION_FILES_LIST.map((file) => (
            <li
              key={file.name}
              className="flex items-start gap-2.5 rounded-lg border border-[#D3ECE7] bg-white px-3 py-2"
            >
              <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-[#009988]" />
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-slate-900">
                  {file.name}
                </p>
                <p className="text-[11px] text-slate-500">{file.desc}</p>
              </div>
              <CheckCircle2 className="ml-auto mt-0.5 h-3.5 w-3.5 shrink-0 text-[#009988]" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
