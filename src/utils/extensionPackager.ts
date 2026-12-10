import JSZip from 'jszip';
import { buildTemplateXlsxBuffer } from './senderLogic';

function buildManifestJson(apiOrigin: string): string {
  return JSON.stringify(
    {
      manifest_version: 3,
      name: 'Nacional Sender - Assistido',
      version: '1.1.0',
      description:
        'Fila assistida para WhatsApp Web com IA de variação de texto e confirmação manual de cada mensagem.',
      permissions: ['storage'],
      host_permissions: apiOrigin ? [`${apiOrigin}/*`] : [],
      icons: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
      action: {
        default_popup: 'popup.html',
        default_title: 'Nacional Sender - Assistido',
        default_icon: {
          '16': 'icons/icon16.png',
          '48': 'icons/icon48.png',
          '128': 'icons/icon128.png',
        },
      },
    },
    null,
    2
  );
}

export const EXTENSION_FILES_LIST = [
  { name: 'manifest.json', desc: 'Manifesto Chrome MV3 com permissão local storage e ícones' },
  { name: 'popup.html', desc: 'Interface principal da extensão em abas (760px)' },
  { name: 'style.css', desc: 'Estilos visuais em verde-petróleo e painel lateral menta' },
  { name: 'popup.js', desc: 'Motor de fila, validação de opt-in, travas e chrome.storage.local' },
  { name: 'xlsx.full.min.js', desc: 'Leitor/gerador local de planilhas Excel (.xlsx/.xls)' },
  { name: 'MODELO-IMPORTACAO.xlsx', desc: 'Planilha modelo pronta com colunas obrigatórias' },
  { name: 'icons/icon16.png · 48 · 128', desc: 'Ícones oficiais da extensão para barra do Chrome' },
  { name: 'LEIA-ME.md', desc: 'Guia de instalação em chrome://extensions e regras LGPD' },
];

const EXTENSION_README = `# Nacional Sender - Assistido 1.1.0

## Objetivo
Extensão Chrome Manifest V3 para organizar contatos autorizados e preparar conversas no WhatsApp Web. A extensão abre uma conversa com a mensagem preenchida; a pessoa responsável confere e envia manualmente no WhatsApp.

## Instalação no Google Chrome
1. Descompacte este arquivo ZIP em uma pasta (ex.: Nacional-Sender).
2. Abra chrome://extensions no Google Chrome.
3. Ative a opção "Modo do desenvolvedor" no canto superior direito.
4. Clique em "Carregar sem compactação".
5. Selecione a pasta Nacional-Sender descompactada.
6. Fixe a extensão na barra do navegador se desejar.

## Regras de autorização e uso
- Apenas valores SIM, S, TRUE, 1, YES, OPTIN, OPT-IN ou AUTORIZADO liberam contatos importados via Excel/CSV.
- Qualquer outro valor bloqueia o contato automaticamente.
- Não automatiza disparos, não clica em Enviar e não injeta scripts no WhatsApp Web.
- Controles padrão: 180 segundos entre aberturas, 5 por hora, 20 por dia, janela 08:00–17:30, segunda a sexta.
- Utilize apenas contatos que autorizaram previamente receber comunicações comerciais.
`;

const EXTENSION_POPUP_HTML = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Nacional Sender - Assistido</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <div class="shell">
      <header class="topbar">
        <div class="brand-tab">
          <span class="chevrons" aria-hidden="true">&raquo;</span>
          <span class="brand-name"><strong>NACIONAL</strong> Sender</span>
        </div>
        <div class="topbar-right">
          <span class="subtitle">Envio Assistido &middot; v1.1.0</span>
          <span id="statusBadge" class="status-text">PAUSADO</span>
          <button id="headerToggleBtn" type="button" class="btn-outline-sm">Ativar fila</button>
        </div>
      </header>

      <nav class="mode-strip" aria-label="Modos">
        <button type="button" class="mode-btn active" data-tab="numbers">
          <span class="radio-dot"></span> Números / Fila
        </button>
        <button type="button" class="mode-btn" data-tab="import">
          <span class="radio-dot"></span> Importar Excel / CSV
        </button>
        <button type="button" class="mode-btn" data-tab="suppression">
          <span class="radio-dot"></span> Lista de Supressão
        </button>
        <button type="button" class="mode-btn" data-tab="report">
          <span class="radio-dot"></span> Relatório (<span id="queueCountTab">0</span>)
        </button>
      </nav>

      <div class="safety-bar">
        <strong>Envio assistido:</strong> abre a conversa no WhatsApp com o texto preenchido para você conferir e enviar manualmente. Não automatiza disparos nem usa APIs privadas.
      </div>

      <div id="noticeBar" class="notice hidden">
        <span id="noticeText"></span>
        <button id="noticeClose" type="button" aria-label="Fechar">&times;</button>
      </div>

      <!-- TAB: NUMBERS / COMPOSER -->
      <section id="tab-numbers" class="tab-pane active">
        <div class="two-col">
          <div class="col-left">
            <div class="fieldset-box">
              <span class="legend-title">Inserir números para envio assistido</span>
              <div id="chipsWrap" class="chips-wrap">
                <span class="country-pill">+55</span>
                <div id="chipsContainer" class="chips-container"></div>
                <input id="quickPhoneInput" type="text" placeholder="Digite DDD + número e tecle Enter..." />
              </div>
              <div class="box-footer">
                <div class="box-footer-left">
                  <button id="downloadTemplateBtn" type="button" class="link-btn">Modelo Excel</button>
                  <label class="inline-check">
                    <input id="manualConsentCheck" type="checkbox" checked />
                    Opt-in autorizado
                  </label>
                </div>
                <div class="box-footer-right">
                  <label for="quickExcelFile" class="link-btn">Importar Excel / CSV</label>
                  <input id="quickExcelFile" type="file" accept=".xlsx,.xls,.csv" class="hidden-input" />
                  <button id="clearQueueBtn" type="button" class="icon-btn" title="Limpar fila">Limpar</button>
                </div>
              </div>
            </div>

            <div class="fieldset-box">
              <span class="legend-title">Mensagem</span>
              <textarea id="draftMessageInput" rows="4" placeholder="Boa tarde! Tudo bem? Olá {nome}, confirmando seu atendimento."></textarea>
              <div id="footerHint" class="footer-hint hidden">
                Rodapé LGPD ativo: "Caso não deseje mais receber nossas mensagens, responda SAIR."
              </div>
              <div class="box-footer">
                <div class="box-footer-left">
                  <button id="addVarNameBtn" type="button" class="var-chip">+{nome}</button>
                  <button id="addVarPhoneBtn" type="button" class="var-chip">+{telefone}</button>
                  <button id="applyMsgBtn" type="button" class="link-btn">Aplicar aos pendentes</button>
                </div>
                <div class="box-footer-right">
                  <button id="copyDraftBtn" type="button" class="var-chip">Copiar</button>
                </div>
              </div>
            </div>

            <div id="currentReviewBox" class="review-box hidden">
              <div class="review-top">
                <strong id="currentLabel">Preparando envio</strong>
                <span id="aiAnalysisText" class="hint-sm">IA analisando texto...</span>
              </div>
              <textarea id="currentRewrittenInput" rows="3" placeholder="Texto adaptado para este cliente..."></textarea>
              <div class="review-actions">
                <button id="sendAndNextBtn" type="button" class="btn-teal">Enviar no WhatsApp e Preparar Próximo</button>
                <button id="regenAiBtn" type="button" class="btn-outline">Mudar forma (IA)</button>
                <button id="skipCurrentBtn" type="button" class="btn-outline">Pular</button>
              </div>
            </div>

            <div class="action-row">
              <button id="openNextBtn" type="button" class="btn-teal btn-lg">Enviar Mensagens</button>
              <button id="toggleReportBtn" type="button" class="btn-outline">Relatório da fila</button>
            </div>
            <p id="readinessHint" class="readiness-hint"></p>
          </div>

          <aside class="col-right">
            <div class="mint-panel">
              <div class="mint-header">
                <h3>Mais Opções e IA</h3>
                <span id="waitLabel" class="wait-mono">Liberado</span>
              </div>

              <label class="opt-check">
                <input id="aiRewriteEnabled" type="checkbox" checked />
                IA de Texto (variar por cliente)
              </label>
              <div class="rule-row">
                <label class="inline-check"><input id="useTimeGap" type="checkbox" /> Intervalo (seg.)</label>
                <input id="minGap" type="number" min="5" max="3600" value="15" />
              </div>
              <div class="rule-row">
                <label class="inline-check"><input id="useCaps" type="checkbox" /> Limite h / dia</label>
                <div class="dual-input">
                  <input id="hourCap" type="number" min="1" max="200" value="30" />
                  <span>/</span>
                  <input id="dayCap" type="number" min="1" max="500" value="100" />
                </div>
              </div>
              <div class="rule-row">
                <label class="inline-check"><input id="useTimeWindow" type="checkbox" /> Horário</label>
                <div class="dual-input">
                  <input id="startTime" type="time" value="08:00" />
                  <span>-</span>
                  <input id="endTime" type="time" value="17:30" />
                </div>
              </div>
              <label class="opt-check">
                <input id="weekdays" type="checkbox" />
                Somente segunda a sexta
              </label>
              <label class="opt-check">
                <input id="includeUnsubscribeFooter" type="checkbox" />
                Rodapé de descadastro (SAIR)
              </label>

              <button id="saveRulesBtn" type="button" class="btn-teal-sm full-w">Salvar opções</button>

              <div class="sidebar-actions">
                <button id="viewQueueBtn" type="button" class="btn-outline full-w">Ver fila completa</button>
                <button id="toggleQueueBtn" type="button" class="btn-outline full-w">Ativar fila</button>
              </div>
            </div>

            <div class="help-links">
              <button id="helpHowBtn" type="button" class="link-btn">Como usar o Envio Assistido?</button>
              <button id="helpConsentBtn" type="button" class="link-btn">Regras de consentimento (LGPD)</button>
            </div>
          </aside>
        </div>
      </section>

      <!-- TAB: IMPORT -->
      <section id="tab-import" class="tab-pane">
        <div class="panel-card">
          <h3>Importar planilha Excel / CSV</h3>
          <p class="hint-sm">Colunas obrigatórias: <strong>telefone</strong>, <strong>mensagem</strong> e <strong>consentimento</strong> (apenas SIM, S, TRUE, 1, YES, OPTIN, OPT-IN ou AUTORIZADO liberam). Coluna <strong>nome</strong> é opcional.</p>
          <div class="import-controls">
            <input id="tabExcelFile" type="file" accept=".xlsx,.xls,.csv" />
            <button id="tabImportBtn" type="button" class="btn-teal">Importar contatos</button>
            <button id="tabModelBtn" type="button" class="btn-outline">Baixar MODELO-IMPORTACAO.xlsx</button>
          </div>
          <p id="importResultMsg" class="hint-sm"></p>
        </div>
      </section>

      <!-- TAB: SUPPRESSION -->
      <section id="tab-suppression" class="tab-pane">
        <div class="panel-card">
          <h3>Lista de supressão</h3>
          <p class="hint-sm">Números cadastrados aqui ficam bloqueados e impedidos de receber novas abordagens.</p>
          <div class="import-controls">
            <input id="blockPhoneInput" type="text" placeholder="Telefone com DDD / código do país" />
            <button id="blockPhoneBtn" type="button" class="btn-teal">Bloquear</button>
          </div>
          <div id="suppressedList" class="suppressed-list">Nenhum número bloqueado.</div>
        </div>
      </section>

      <!-- TAB: REPORT -->
      <section id="tab-report" class="tab-pane">
        <div class="stats-grid">
          <div><strong id="statPending">0</strong><span>Pendentes</span></div>
          <div><strong id="statOpened">0</strong><span>Abertas (total)</span></div>
          <div><strong id="statSent">0</strong><span>Marcados enviados</span></div>
          <div><strong id="statBlocked">0</strong><span>Sem autorização / bloq.</span></div>
        </div>
        <div id="queueList" class="queue-list">Nenhum contato carregado.</div>
      </section>

      <footer class="foot">
        Dados locais no Chrome &middot; Uso restrito a contatos que autorizaram comunicações comerciais.
      </footer>
    </div>
    <script src="xlsx.full.min.js"></script>
    <script src="popup.js"></script>
  </body>
</html>
`;

const EXTENSION_STYLE_CSS = `* { box-sizing: border-box; }
body {
  margin: 0;
  width: 760px;
  background: #ffffff;
  color: #1e293b;
  font: 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
.shell { display: flex; flex-direction: column; min-height: 520px; }
.topbar {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid #e2e8f0;
  background: #ffffff;
}
.brand-tab {
  display: flex;
  align-items: center;
  gap: 6px;
  background: #009988;
  color: #ffffff;
  padding: 10px 18px;
  border-bottom-right-radius: 16px;
  white-space: nowrap;
}
.chevrons { font-size: 18px; font-weight: 700; opacity: 0.9; }
.brand-name { font-size: 15px; letter-spacing: 0.02em; }
.topbar-right {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 16px;
}
.subtitle { font-weight: 600; color: #007a6c; font-size: 12px; }
.status-text { font-weight: 700; font-size: 11px; color: #b45309; }
.status-text.active { color: #007a6c; }
.mode-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  padding: 10px 16px;
  border-bottom: 1px solid #f1f5f9;
}
.mode-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: 0;
  padding: 2px 0;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}
.mode-btn.active { color: #0f172a; }
.radio-dot {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 1.5px solid #94a3b8;
  display: inline-block;
  position: relative;
}
.mode-btn.active .radio-dot { border-color: #009988; }
.mode-btn.active .radio-dot::after {
  content: "";
  position: absolute;
  inset: 2.5px;
  border-radius: 50%;
  background: #009988;
}
.safety-bar {
  margin: 10px 16px 0;
  padding: 7px 10px;
  border-radius: 6px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #78350f;
  font-size: 11px;
}
.notice {
  margin: 8px 16px 0;
  padding: 7px 10px;
  border-radius: 6px;
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
}
.notice.warn { background: #fffbeb; border-color: #fde68a; color: #92400e; }
.notice.err { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
.notice button { background: none; border: 0; font-size: 15px; cursor: pointer; color: inherit; }
.hidden { display: none !important; }
.tab-pane { display: none; padding: 14px 16px; flex: 1; }
.tab-pane.active { display: block; }
.two-col { display: grid; grid-template-columns: 1.6fr 1fr; gap: 14px; }
.fieldset-box {
  position: relative;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 14px 12px 8px;
  margin-bottom: 14px;
  background: #ffffff;
}
.legend-title {
  position: absolute;
  top: -9px;
  left: 10px;
  background: #ffffff;
  padding: 0 5px;
  font-size: 12px;
  font-weight: 700;
  color: #1e293b;
}
.chips-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  align-content: flex-start;
  gap: 5px;
  min-height: 92px;
  max-height: 125px;
  overflow-y: auto;
  padding-bottom: 6px;
}
.chips-container { display: contents; }
.country-pill {
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  border-radius: 4px;
  padding: 3px 7px;
  font-family: monospace;
  font-size: 11px;
  color: #334155;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid #84cbc1;
  background: #f4fbf9;
  border-radius: 4px;
  padding: 2px 6px;
  font-family: monospace;
  font-size: 11px;
  color: #0f172a;
}
.chip.opened { border-color: #f59e0b; background: #fffbeb; }
.chip.blocked { border-color: #fca5a5; background: #fef2f2; }
.chip button {
  background: none;
  border: 0;
  cursor: pointer;
  color: #64748b;
  font-size: 12px;
  padding: 0;
}
#quickPhoneInput {
  border: 0;
  outline: none;
  flex: 1;
  min-width: 140px;
  font-size: 11px;
  padding: 4px;
}
textarea {
  width: 100%;
  border: 0;
  outline: none;
  resize: vertical;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: #0f172a;
}
.footer-hint {
  font-size: 10.5px;
  color: #64748b;
  border-top: 1px dashed #e2e8f0;
  padding-top: 4px;
  margin-top: 4px;
}
.box-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-top: 1px solid #f1f5f9;
  padding-top: 7px;
  margin-top: 4px;
}
.box-footer-left, .box-footer-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.inline-check { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: #475569; cursor: pointer; }
.link-btn {
  background: none;
  border: 0;
  padding: 0;
  color: #007a6c;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.link-btn:hover { text-decoration: underline; }
.icon-btn {
  background: none;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  padding: 2px 7px;
  font-size: 11px;
  color: #64748b;
  cursor: pointer;
}
.var-chip {
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  padding: 2px 6px;
  font-family: monospace;
  font-size: 10.5px;
  cursor: pointer;
  color: #334155;
}
.hidden-input { display: none; }
.review-box {
  border: 1px solid #009988;
  background: #f4fbf9;
  border-radius: 6px;
  padding: 9px 11px;
  margin-bottom: 10px;
}
.review-box textarea {
  border: 1px solid #bce0d9;
  border-radius: 4px;
  padding: 6px;
  margin: 4px 0 8px;
  background: #ffffff;
}
.review-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 4px; font-size: 11.5px; }
.review-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.action-row { display: flex; align-items: center; gap: 10px; }
.btn-teal {
  background: #009988;
  color: #ffffff;
  border: 0;
  border-radius: 6px;
  padding: 8px 16px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.btn-teal:hover { background: #008274; }
.btn-teal-sm {
  background: #009988;
  color: #ffffff;
  border: 0;
  border-radius: 5px;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  margin-top: 8px;
}
.btn-outline {
  background: #ffffff;
  color: #007a6c;
  border: 1px solid #009988;
  border-radius: 6px;
  padding: 7px 12px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.btn-outline:hover { background: #eef7f5; }
.btn-outline-sm {
  background: #ffffff;
  color: #007a6c;
  border: 1px solid #009988;
  border-radius: 5px;
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.full-w { width: 100%; margin-top: 6px; }
.readiness-hint { margin: 6px 0 0; font-size: 11px; color: #b45309; min-height: 15px; }
.mint-panel {
  background: #eef7f5;
  border: 1px solid #d3ece7;
  border-radius: 8px;
  padding: 12px;
}
.mint-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.mint-header h3 { margin: 0; font-size: 13px; color: #0f172a; }
.wait-mono { font-family: monospace; font-size: 11px; font-weight: 600; color: #007a6c; }
.rule-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 7px;
  font-size: 11.5px;
}
.rule-row input[type="number"], .rule-row input[type="time"] {
  border: 1px solid #bce0d9;
  border-radius: 4px;
  padding: 2px 5px;
  font-family: monospace;
  font-size: 11px;
  background: #ffffff;
}
.rule-row input[type="number"] { width: 52px; text-align: right; }
.dual-input { display: flex; align-items: center; gap: 3px; }
.opt-check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  margin-bottom: 6px;
  cursor: pointer;
}
.sidebar-actions { margin-top: 8px; }
.help-links { margin-top: 10px; display: flex; flex-direction: column; gap: 5px; padding-left: 2px; }
.panel-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; }
.panel-card h3 { margin: 0 0 6px; font-size: 14px; }
.hint-sm { font-size: 11px; color: #64748b; margin: 4px 0; }
.import-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 10px; }
.import-controls input[type="text"] {
  flex: 1;
  min-width: 220px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 7px 10px;
  font-family: monospace;
  font-size: 12px;
}
.suppressed-list {
  margin-top: 10px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  max-height: 220px;
  overflow-y: auto;
  padding: 8px;
  font-size: 11.5px;
}
.supp-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 5px 4px;
  border-bottom: 1px solid #f1f5f9;
  font-family: monospace;
}
.supp-row:last-child { border-bottom: 0; }
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}
.stats-grid div {
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 8px 10px;
  background: #f8fafc;
}
.stats-grid strong { display: block; font-size: 16px; font-family: monospace; color: #0f172a; }
.stats-grid span { font-size: 10.5px; color: #64748b; }
.queue-list {
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  max-height: 250px;
  overflow-y: auto;
}
.q-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border-bottom: 1px solid #f1f5f9;
  font-size: 11.5px;
}
.q-row:last-child { border-bottom: 0; }
.foot {
  border-top: 1px solid #f1f5f9;
  background: #f8fafc;
  padding: 7px 16px;
  text-align: center;
  font-size: 10.5px;
  color: #64748b;
}
`;

const EXTENSION_POPUP_JS = `const API_BASE_URL = "__API_BASE_URL__";
const $ = (id) => document.getElementById(id);
const DEFAULT = {
  minGap: 15,
  hourCap: 30,
  dayCap: 100,
  startTime: "08:00",
  endTime: "17:30",
  weekdays: false,
  includeUnsubscribeFooter: false,
  aiRewriteEnabled: true,
  useTimeGap: false,
  useCaps: false,
  useTimeWindow: false,
};
let S = {
  queue: [],
  openedLog: [],
  suppressed: [],
  rules: { ...DEFAULT },
  paused: false,
  currentId: null,
  nextAllowedAt: 0,
  draftMessage: "",
};
let batchActive = false;
let previousVariations = [];

const now = () => Date.now();
const digits = (v) => String(v ?? "").replace(/\\D/g, "");
const norm = (v) => String(v ?? "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

function phone(v) {
  let p = digits(v);
  if (p.startsWith("00")) p = p.slice(2);
  if (p.length === 10 || p.length === 11) p = "55" + p;
  return /^55\\d{10,11}$/.test(p) ? p : null;
}

function yes(v) {
  return ["sim", "s", "true", "1", "yes", "optin", "opt-in", "autorizado"].includes(
    String(v ?? "").trim().toLowerCase()
  );
}

function showNotice(text, type) {
  const bar = $("noticeBar");
  bar.className = "notice" + (type === "warn" ? " warn" : type === "err" ? " err" : "");
  $("noticeText").textContent = text;
}

function switchTab(tabId) {
  document.querySelectorAll(".mode-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".tab-pane").forEach((p) => {
    p.classList.toggle("active", p.id === "tab-" + tabId);
  });
}

async function load() {
  const x = await chrome.storage.local.get("nacionalSender");
  if (x.nacionalSender) {
    S = { ...S, ...x.nacionalSender, rules: { ...DEFAULT, ...(x.nacionalSender.rules || {}) } };
  }
  fill();
  render();
}

async function save() {
  await chrome.storage.local.set({ nacionalSender: S });
  render();
}

function fill() {
  for (const k of Object.keys(DEFAULT)) {
    const el = $(k);
    if (!el) continue;
    if (el.type === "checkbox") el.checked = !!S.rules[k];
    else el.value = S.rules[k];
  }
  $("draftMessageInput").value = S.draftMessage || "";
}

function readRules() {
  return {
    minGap: +$("minGap").value,
    hourCap: +$("hourCap").value,
    dayCap: +$("dayCap").value,
    startTime: $("startTime").value,
    endTime: $("endTime").value,
    weekdays: $("weekdays").checked,
    includeUnsubscribeFooter: $("includeUnsubscribeFooter").checked,
    aiRewriteEnabled: $("aiRewriteEnabled").checked,
    useTimeGap: $("useTimeGap").checked,
    useCaps: $("useCaps").checked,
    useTimeWindow: $("useTimeWindow").checked,
  };
}

function valid(r) {
  return (
    Number.isInteger(r.minGap) && r.minGap >= 5 && r.minGap <= 3600 &&
    Number.isInteger(r.hourCap) && r.hourCap >= 1 && r.hourCap <= 200 &&
    Number.isInteger(r.dayCap) && r.dayCap >= 1 && r.dayCap <= 500 &&
    r.hourCap <= r.dayCap &&
    /^\\d{2}:\\d{2}$/.test(r.startTime) &&
    /^\\d{2}:\\d{2}$/.test(r.endTime) &&
    r.startTime < r.endTime
  );
}

function counts() {
  const d = new Date();
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const hourStart = now() - 3600000;
  S.openedLog = S.openedLog.filter((x) => x.time >= dayStart - 86400000);
  return {
    day: S.openedLog.filter((x) => x.time >= dayStart).length,
    hour: S.openedLog.filter((x) => x.time >= hourStart).length,
  };
}

function waitMs() {
  if (!S.rules.useTimeGap) return 0;
  return Math.max(0, (S.nextAllowedAt || 0) - now());
}

function inWindow() {
  if (!S.rules.useTimeWindow) return true;
  const d = new Date();
  const day = d.getDay();
  const mins = d.getHours() * 60 + d.getMinutes();
  const [sh, sm] = S.rules.startTime.split(":").map(Number);
  const [eh, em] = S.rules.endTime.split(":").map(Number);
  return (!S.rules.weekdays || (day >= 1 && day <= 5)) && mins >= sh * 60 + sm && mins < eh * 60 + em;
}

function eligible(c) {
  return c.consent === true && c.status === "pending" && !S.suppressed.includes(c.phone);
}

function statusLabel(c) {
  if (!c.consent) return "Sem autorização";
  if (S.suppressed.includes(c.phone) || c.status === "blocked") return "Bloqueado";
  if (c.status === "sent") return "Enviado";
  if (c.status === "opened") return "Conversa aberta";
  if (c.status === "skipped") return "Pulado";
  return "Pendente";
}

function render() {
  const cts = counts();
  const cur = S.queue.find((c) => c.id === S.currentId && eligible(c));
  const pending = S.queue.filter(eligible).length;
  const blocked = S.queue.filter((c) => !c.consent || S.suppressed.includes(c.phone) || c.status === "blocked").length;
  const sent = S.queue.filter((c) => c.status === "sent").length;

  $("statusBadge").textContent = S.paused ? "PAUSADO" : "FILA ATIVA";
  $("statusBadge").className = "status-text" + (S.paused ? "" : " active");
  $("headerToggleBtn").textContent = S.paused ? "Ativar fila" : "Pausar fila";
  $("toggleQueueBtn").textContent = S.paused ? "Ativar fila" : "Pausar fila";
  $("queueCountTab").textContent = S.queue.length;
  $("statPending").textContent = pending;
  $("statOpened").textContent = S.openedLog.length;
  $("statSent").textContent = sent;
  $("statBlocked").textContent = blocked;

  const wMs = waitMs();
  $("waitLabel").textContent = wMs
    ? Math.ceil(wMs / 1000) + "s"
    : S.rules.useCaps && cts.hour >= S.rules.hourCap
      ? "Limite/h"
      : S.rules.useCaps && cts.day >= S.rules.dayCap
        ? "Limite/dia"
        : !inWindow()
          ? "Fora horário"
          : "Liberado";

  $("footerHint").classList.toggle("hidden", !S.rules.includeUnsubscribeFooter);

  let reason = "";
  if (S.paused) reason = "Fila pausada.";
  else if (!inWindow()) reason = "Fora do horário operacional configurado.";
  else if (S.rules.useCaps && (cts.hour >= S.rules.hourCap || cts.day >= S.rules.dayCap)) reason = "Limite operacional configurado atingido.";
  else if (wMs > 0) reason = "Aguarde " + Math.ceil(wMs / 1000) + "s antes do próximo envio.";
  $("readinessHint").textContent = reason;

  const reviewBox = $("currentReviewBox");
  if (batchActive && cur) {
    reviewBox.classList.remove("hidden");
    $("currentLabel").textContent = "Cliente: " + (cur.name || cur.phone) + " (restam " + pending + ")";
    $("aiAnalysisText").textContent = cur.aiAnalysis || "Texto pronto para envio";
    if (document.activeElement !== $("currentRewrittenInput")) {
      $("currentRewrittenInput").value = cur.rewrittenMessage || cur.message || "";
    }
    $("sendAndNextBtn").disabled = wMs > 0;
  } else {
    reviewBox.classList.add("hidden");
  }

  // Chips
  const chipsContainer = $("chipsContainer");
  chipsContainer.innerHTML = "";
  S.queue.filter((c) => c.status === "pending" || c.status === "opened").forEach((c) => {
    const chip = document.createElement("span");
    chip.className = "chip" + (c.status === "opened" ? " opened" : !eligible(c) ? " blocked" : "");
    const txt = document.createElement("span");
    txt.textContent = c.phone.startsWith("55") ? c.phone.slice(2) : c.phone;
    const rm = document.createElement("button");
    rm.type = "button";
    rm.textContent = "×";
    rm.addEventListener("click", async () => {
      S.queue = S.queue.filter((x) => x.id !== c.id);
      if (S.currentId === c.id) S.currentId = null;
      await save();
    });
    chip.appendChild(txt);
    chip.appendChild(rm);
    chipsContainer.appendChild(chip);
  });

  // Queue report list
  const qList = $("queueList");
  qList.innerHTML = "";
  if (!S.queue.length) {
    qList.textContent = "Nenhum contato carregado.";
  } else {
    S.queue.slice(0, 100).forEach((c) => {
      const row = document.createElement("div");
      row.className = "q-row";
      const left = document.createElement("div");
      const b = document.createElement("strong");
      b.textContent = (c.name || "Contato") + " (" + c.phone + ")";
      left.appendChild(b);
      const right = document.createElement("span");
      right.textContent = statusLabel(c);
      const actions = document.createElement("span");
      actions.style.display = "inline-flex";
      actions.style.gap = "6px";
      actions.style.alignItems = "center";
      actions.appendChild(right);
      if (!S.suppressed.includes(c.phone)) {
        const blk = document.createElement("button");
        blk.type = "button";
        blk.className = "icon-btn";
        blk.textContent = "Bloquear";
        blk.addEventListener("click", async () => {
          S.suppressed.push(c.phone);
          S.queue.forEach((x) => { if (x.phone === c.phone) x.status = "blocked"; });
          if (S.currentId === c.id) S.currentId = null;
          await save();
        });
        actions.appendChild(blk);
      }
      row.appendChild(left);
      row.appendChild(actions);
      qList.appendChild(row);
    });
  }

  // Suppressed list
  const sList = $("suppressedList");
  sList.innerHTML = "";
  if (!S.suppressed.length) {
    sList.textContent = "Nenhum número bloqueado.";
  } else {
    S.suppressed.forEach((p) => {
      const row = document.createElement("div");
      row.className = "supp-row";
      const sp = document.createElement("span");
      sp.textContent = p;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "link-btn";
      btn.textContent = "Remover";
      btn.addEventListener("click", async () => {
        S.suppressed = S.suppressed.filter((x) => x !== p);
        await save();
      });
      row.appendChild(sp);
      row.appendChild(btn);
      sList.appendChild(row);
    });
  }
}

function csvRows(input) {
  const rows = [];
  let row = [], value = "", quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (quoted && input[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if ((ch === "," || ch === ";") && !quoted) {
      row.push(value.trim()); value = "";
    } else if (ch === "\\n" && !quoted) {
      row.push(value.trim()); rows.push(row); row = []; value = "";
    } else if (ch !== "\\r") {
      value += ch;
    }
  }
  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function rowsToContacts(rows) {
  if (!rows.length) throw Error("Arquivo vazio.");
  const headers = rows[0].map(norm);
  const idx = (names) => headers.findIndex((x) => names.includes(x));
  const pi = idx(["telefone", "celular", "whatsapp", "phone", "mobile", "numero", "contato"]);
  const ni = idx(["nome", "name", "cliente", "empresa"]);
  const mi = idx(["mensagem", "message", "texto"]);
  const ci = idx(["consentimento", "consent", "optin", "autorizacao"]);
  if (pi < 0 || mi < 0 || ci < 0) throw Error("A planilha precisa das colunas telefone, mensagem e consentimento.");
  const existing = new Set(S.queue.map((c) => c.phone));
  let added = 0, skipped = 0;
  const out = [];
  for (const r of rows.slice(1)) {
    const p = phone(r[pi]), consent = yes(r[ci]), msg = String(r[mi] ?? "").trim();
    if (!p || !msg || existing.has(p) || S.suppressed.includes(p)) { skipped++; continue; }
    existing.add(p);
    out.push({ id: crypto.randomUUID(), phone: p, name: ni >= 0 ? String(r[ni] ?? "") : "", message: msg, consent, status: consent ? "pending" : "blocked" });
    added++;
  }
  return { out, added, skipped };
}

async function importSpreadsheet(file) {
  let rows;
  if (/\\.xlsx?$/i.test(file.name)) {
    if (!window.XLSX) throw Error("Biblioteca Excel não carregada.");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false });
  } else {
    rows = csvRows(await file.text());
  }
  const result = rowsToContacts(rows);
  S.queue.push(...result.out);
  if (result.out.length && !S.draftMessage) {
    S.draftMessage = result.out[0].message;
    $("draftMessageInput").value = S.draftMessage;
  }
  await save();
  const msg = result.added + " adicionados; " + result.skipped + " ignorados. Contatos sem autorização ficam bloqueados.";
  $("importResultMsg").textContent = msg;
  showNotice(msg, "ok");
}

function downloadTemplate() {
  if (!window.XLSX) { showNotice("Biblioteca Excel indisponível.", "err"); return; }
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ["telefone", "nome", "mensagem", "consentimento"],
    ["11999990001", "Mariana Costa", "Olá {nome}, confirmando seu atendimento.", "SIM"],
    ["5521988880002", "Carlos Eduardo", "Oi {nome}, tudo bem?", "AUTORIZADO"],
    ["31977770003", "Fernanda Lima", "Olá {nome}, contato pendente.", "NAO"],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, "Contatos");
  XLSX.writeFile(wb, "MODELO-IMPORTACAO.xlsx");
}

document.querySelectorAll(".mode-btn").forEach((b) => {
  b.addEventListener("click", () => switchTab(b.dataset.tab));
});
$("noticeClose").addEventListener("click", () => $("noticeBar").classList.add("hidden"));
$("headerToggleBtn").addEventListener("click", async () => { S.paused = !S.paused; await save(); });
$("toggleQueueBtn").addEventListener("click", async () => { S.paused = !S.paused; await save(); });
$("viewQueueBtn").addEventListener("click", () => switchTab("report"));
$("toggleReportBtn").addEventListener("click", () => switchTab("report"));
$("downloadTemplateBtn").addEventListener("click", downloadTemplate);
$("tabModelBtn").addEventListener("click", downloadTemplate);

$("quickExcelFile").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try { await importSpreadsheet(f); } catch (err) { showNotice(err.message, "err"); }
  e.target.value = "";
});

$("tabImportBtn").addEventListener("click", async () => {
  const f = $("tabExcelFile").files[0];
  if (!f) { showNotice("Selecione um arquivo Excel ou CSV.", "warn"); return; }
  try { await importSpreadsheet(f); } catch (err) { $("importResultMsg").textContent = err.message; showNotice(err.message, "err"); }
});

$("quickPhoneInput").addEventListener("keydown", async (e) => {
  if (e.key !== "Enter" && e.key !== "," && e.key !== ";") return;
  e.preventDefault();
  const tokens = e.target.value.split(/[\\n,;\\s]+/).filter(Boolean);
  if (!tokens.length) return;
  const msg = ($("draftMessageInput").value || "").trim() || "Olá {nome}, tudo bem? Entrando em contato conforme seu cadastro.";
  if (!$("draftMessageInput").value.trim()) {
    $("draftMessageInput").value = msg;
    S.draftMessage = msg;
  }
  const consent = $("manualConsentCheck").checked;
  const existing = new Set(S.queue.map((c) => c.phone));
  let added = 0;
  for (const t of tokens) {
    const p = phone(t);
    if (!p || existing.has(p) || S.suppressed.includes(p)) continue;
    existing.add(p);
    S.queue.push({ id: crypto.randomUUID(), phone: p, name: "", message: msg, consent, status: consent ? "pending" : "blocked" });
    added++;
  }
  e.target.value = "";
  await save();
  if (!added) showNotice("Nenhum número novo válido adicionado.", "warn");
});

$("draftMessageInput").addEventListener("input", async (e) => {
  S.draftMessage = e.target.value;
  await chrome.storage.local.set({ nacionalSender: S });
});

$("addVarNameBtn").addEventListener("click", () => {
  $("draftMessageInput").value += ($("draftMessageInput").value ? " " : "") + "{nome}";
  S.draftMessage = $("draftMessageInput").value;
});
$("addVarPhoneBtn").addEventListener("click", () => {
  $("draftMessageInput").value += ($("draftMessageInput").value ? " " : "") + "{telefone}";
  S.draftMessage = $("draftMessageInput").value;
});
$("applyMsgBtn").addEventListener("click", async () => {
  const text = ($("draftMessageInput").value || "").trim();
  if (!text) return;
  S.queue.forEach((c) => { if (c.status === "pending") c.message = text; });
  await save();
  showNotice("Texto aplicado aos contatos pendentes.", "ok");
});
$("copyDraftBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("draftMessageInput").value || "");
    showNotice("Mensagem copiada.", "ok");
  } catch {
    showNotice("Não foi possível copiar automaticamente.", "warn");
  }
});
$("clearQueueBtn").addEventListener("click", async () => {
  S.queue = [];
  S.currentId = null;
  await save();
  showNotice("Fila limpa.", "ok");
});

$("saveRulesBtn").addEventListener("click", async () => {
  const r = readRules();
  if (!valid(r)) { showNotice("Regras inválidas. Confira limites e horários.", "err"); return; }
  S.rules = r;
  await save();
  showNotice("Travas operacionais salvas.", "ok");
});

function buildWaLink(contact) {
  const source = contact.rewrittenMessage || contact.message;
  let msg = source.replace(/\\{nome\\}/gi, contact.name || "").replace(/\\{telefone\\}/gi, contact.phone).trim();
  if (S.rules.includeUnsubscribeFooter) msg += "\\n\\nCaso não deseje mais receber nossas mensagens, responda SAIR.";
  return "https://wa.me/" + contact.phone + "?text=" + encodeURIComponent(msg);
}

function openConversationUrl(url) {
  if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url });
    return true;
  }
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

async function prepareContactWithAi(contact) {
  S.currentId = contact.id;
  if (!S.rules.aiRewriteEnabled) {
    contact.rewrittenMessage = undefined;
    contact.aiAnalysis = undefined;
    await save();
    return;
  }
  $("aiAnalysisText").textContent = "IA analisando e reescrevendo mensagem...";
  $("sendAndNextBtn").disabled = true;
  try {
    const resp = await fetch(API_BASE_URL + "/api/ai/rewrite-message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseMessage: contact.message || S.draftMessage,
        contactName: contact.name || undefined,
        contactPhone: contact.phone,
        previousVariations,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || "Erro na IA");
    contact.rewrittenMessage = data.rewrittenMessage;
    contact.aiAnalysis = data.analysis;
    previousVariations = [...previousVariations.slice(-6), data.rewrittenMessage];
  } catch (err) {
    showNotice(err.message || "Falha ao conectar com a IA.", "err");
  } finally {
    await save();
  }
}

$("currentRewrittenInput").addEventListener("input", (e) => {
  const c = S.queue.find((x) => x.id === S.currentId);
  if (c) c.rewrittenMessage = e.target.value;
});

$("openNextBtn").addEventListener("click", async () => {
  const rawInput = ($("quickPhoneInput").value || "").trim();
  if (rawInput) {
    const tokens = rawInput.split(/[\\n,;\\s]+/).filter(Boolean);
    const msg = ($("draftMessageInput").value || "").trim() || "Olá {nome}, tudo bem? Entrando em contato conforme seu cadastro.";
    if (!$("draftMessageInput").value.trim()) {
      $("draftMessageInput").value = msg;
      S.draftMessage = msg;
    }
    const consent = $("manualConsentCheck").checked;
    const existing = new Set(S.queue.map((c) => c.phone));
    for (const t of tokens) {
      const p = phone(t);
      if (p && !existing.has(p) && !S.suppressed.includes(p)) {
        existing.add(p);
        S.queue.push({ id: crypto.randomUUID(), phone: p, name: "", message: msg, consent, status: consent ? "pending" : "blocked" });
      }
    }
    $("quickPhoneInput").value = "";
  }
  S.paused = false;
  if (!inWindow()) { showNotice("Fora do horário operacional configurado.", "warn"); await save(); return; }
  const cts = counts();
  if (S.rules.useCaps && (cts.hour >= S.rules.hourCap || cts.day >= S.rules.dayCap)) { showNotice("Limite operacional configurado atingido.", "warn"); await save(); return; }
  const contact = S.queue.find(eligible);
  if (!contact) { showNotice("Adicione pelo menos um contato autorizado para enviar.", "warn"); await save(); return; }
  batchActive = true;
  await prepareContactWithAi(contact);
});

$("regenAiBtn").addEventListener("click", async () => {
  const c = S.queue.find((x) => x.id === S.currentId && eligible(x));
  if (c) await prepareContactWithAi(c);
});

$("sendAndNextBtn").addEventListener("click", async () => {
  const c = S.queue.find((x) => x.id === S.currentId);
  if (!c) return;
  if (waitMs() > 0) { showNotice("Aguarde " + Math.ceil(waitMs() / 1000) + "s.", "warn"); return; }
  const waUrl = buildWaLink(c);
  openConversationUrl(waUrl);
  c.status = "sent";
  c.sentAt = now();
  S.openedLog.push({ phone: c.phone, time: now(), id: c.id });
  if (S.rules.useTimeGap) S.nextAllowedAt = now() + S.rules.minGap * 1000;
  const next = S.queue.find(eligible);
  if (!next) {
    batchActive = false;
    S.currentId = null;
    await save();
    showNotice("Todos os contatos da fila foram enviados!", "ok");
    return;
  }
  await prepareContactWithAi(next);
});

$("skipCurrentBtn").addEventListener("click", async () => {
  const c = S.queue.find((x) => x.id === S.currentId);
  if (c) c.status = "skipped";
  const next = S.queue.find(eligible);
  if (!next) {
    batchActive = false;
    S.currentId = null;
    await save();
    showNotice("Fim da fila alcançado.", "ok");
    return;
  }
  await prepareContactWithAi(next);
});

$("blockPhoneBtn").addEventListener("click", async () => {
  const p = phone($("blockPhoneInput").value);
  if (!p) { showNotice("Informe um telefone válido com DDD.", "err"); return; }
  if (!S.suppressed.includes(p)) S.suppressed.push(p);
  S.queue.forEach((c) => { if (c.phone === p) c.status = "blocked"; });
  $("blockPhoneInput").value = "";
  await save();
  showNotice("Número bloqueado na lista de supressão.", "ok");
});

$("helpHowBtn").addEventListener("click", () => {
  showNotice("Importe contatos autorizados, ative a fila, clique em Abrir próximo WhatsApp, envie manualmente e marque Enviado ou Pular.", "ok");
});
$("helpConsentBtn").addEventListener("click", () => {
  showNotice("Apenas SIM, S, TRUE, 1, YES, OPTIN, OPT-IN ou AUTORIZADO liberam contatos importados.", "ok");
});

load();
setInterval(render, 1000);
`;

async function createExtensionIconPng(size: number): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const radius = Math.round(size * 0.22);
  ctx.fillStyle = '#009988';
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const midY = size * 0.5;
  const topY = size * 0.28;
  const botY = size * 0.72;
  const offset = size * 0.18;

  // First chevron >
  ctx.beginPath();
  ctx.moveTo(size * 0.24, topY);
  ctx.lineTo(size * 0.24 + offset, midY);
  ctx.lineTo(size * 0.24, botY);
  ctx.stroke();

  // Second chevron >
  ctx.beginPath();
  ctx.moveTo(size * 0.5, topY);
  ctx.lineTo(size * 0.5 + offset, midY);
  ctx.lineTo(size * 0.5, botY);
  ctx.stroke();

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function downloadChromeExtensionZip(): Promise<void> {
  const zip = new JSZip();
  const folder = zip.folder('Nacional-Sender');
  if (!folder) {
    throw new Error('Falha ao inicializar pacote ZIP.');
  }

  const apiOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';

  folder.file('manifest.json', buildManifestJson(apiOrigin));
  folder.file('LEIA-ME.md', EXTENSION_README);
  folder.file('popup.html', EXTENSION_POPUP_HTML);
  folder.file('style.css', EXTENSION_STYLE_CSS);
  folder.file(
    'popup.js',
    EXTENSION_POPUP_JS.replace('__API_BASE_URL__', apiOrigin)
  );

  const iconsFolder = folder.folder('icons');
  if (iconsFolder) {
    for (const size of [16, 48, 128]) {
      const iconBlob = await createExtensionIconPng(size);
      if (iconBlob) {
        iconsFolder.file(`icon${size}.png`, iconBlob);
      }
    }
  }

  const xlsxResponse = await fetch('/assets/aistudio/xlsx.full.min_cc015130.js');
  if (!xlsxResponse.ok) {
    throw new Error('Não foi possível incluir xlsx.full.min.js no pacote.');
  }
  const xlsxContent = await xlsxResponse.text();
  folder.file('xlsx.full.min.js', xlsxContent);

  const templateBuffer = buildTemplateXlsxBuffer();
  if (templateBuffer) {
    folder.file('MODELO-IMPORTACAO.xlsx', templateBuffer);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Nacional-Sender-Assistido-v1.1.0.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
