import { X } from 'lucide-react';

interface GuideModalProps {
  topic: 'howto' | 'consent' | 'limits' | null;
  onClose: () => void;
}

export function GuideModal({ topic, onClose }: GuideModalProps) {
  if (!topic) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between rounded-t-xl bg-[#009988] px-5 py-3.5 text-white">
          <h3 className="text-sm font-semibold">
            {topic === 'howto'
              ? 'Como funciona o Envio Assistido'
              : topic === 'consent'
                ? 'Regras de autorização e LGPD'
                : 'Segurança e limitações operacionais'}
          </h3>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="rounded p-1 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5 text-xs leading-relaxed text-slate-700">
          {topic === 'howto' && (
            <>
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>Digite os telefones com DDD ou importe uma planilha Excel/CSV revisada.</li>
                <li>Escreva a mensagem base (suporta variáveis {'{nome}'} e {'{telefone}'}).</li>
                <li>Deixe a opção <strong>IA de Texto</strong> marcada para que cada cliente receba uma variação única sem perder o sentido.</li>
                <li>Clique em <strong>Enviar Mensagens</strong>: a IA analisa o texto, cria a variação do 1º contato e libera o botão para abrir no WhatsApp.</li>
                <li>Ao clicar para enviar no WhatsApp, o sistema marca como enviado, analisa e adapta automaticamente o texto do próximo contato e repete até concluir toda a fila.</li>
              </ol>
              <p className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                Por segurança e compatibilidade com o WhatsApp Web, a confirmação final na janela aberta do WhatsApp é feita pelo operador.
              </p>
            </>
          )}

          {topic === 'consent' && (
            <>
              <ul className="list-disc space-y-1.5 pl-4">
                <li>
                  Na importação de planilhas, apenas <span className="font-mono">SIM, S, TRUE, 1, YES, OPTIN, OPT-IN</span> ou{' '}
                  <span className="font-mono">AUTORIZADO</span> liberam o contato. Qualquer outro valor bloqueia automaticamente.
                </li>
                <li>
                  Mantenha registro da origem, data e finalidade da autorização em sistema autorizado pela empresa.
                </li>
                <li>
                  Não importe listas compradas, extraídas de grupos ou de origem desconhecida.
                </li>
                <li>
                  Respeite imediatamente pedidos de descadastro cadastrando o número na <strong>Lista de Supressão</strong>.
                </li>
              </ul>
            </>
          )}

          {topic === 'limits' && (
            <>
              <ul className="list-disc space-y-1.5 pl-4">
                <li>Não envia mensagens automaticamente e não clica no botão Enviar.</li>
                <li>Não injeta scripts no WhatsApp Web nem usa APIs privadas ou automação de QR.</li>
                <li>
                  Os limites padrão (180s entre aberturas, 5/hora, 20/dia, 08:00–17:30 seg–sex) são controles internos de organização e não garantem ausência de bloqueios.
                </li>
                <li>
                  Todos os dados permanecem armazenados localmente no seu navegador.
                </li>
              </ul>
            </>
          )}

          <div className="pt-2 text-right">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md bg-[#009988] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#008274]"
            >
              Entendi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
