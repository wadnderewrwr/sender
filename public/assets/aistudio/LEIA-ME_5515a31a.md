# Nacional Sender - Assistido 1.1.0

## Objetivo
Extensão Chrome Manifest V3 para organizar contatos autorizados e preparar conversas no WhatsApp Web. A extensão abre uma conversa com a mensagem preenchida; a pessoa responsável confere e envia manualmente no WhatsApp.

## Recursos
- Importação de Excel (.xlsx/.xls) e CSV.
- Colunas: telefone, mensagem e consentimento; nome é opcional.
- Personalização de {nome} e {telefone}.
- Fila pausável, status manual e histórico local de conversas abertas.
- Lista de supressão para impedir novas abordagens a números cadastrados.
- Intervalo mínimo, limites operacionais e janela de horário configuráveis.
- Dados armazenados localmente no perfil do Chrome.

## Regras de autorização
- Apenas valores SIM, S, TRUE, 1, YES, OPTIN, OPT-IN ou AUTORIZADO liberam o contato.
- Qualquer outro valor bloqueia o contato.
- O campo é uma declaração importada; a extensão não verifica a prova de consentimento. Mantenha registro da origem, data e finalidade da autorização em sistema autorizado pela empresa.
- Não importe listas compradas, extraídas de grupos ou de origem desconhecida.
- Respeite pedidos de descadastro e cadastre o número imediatamente na lista de supressão.

## Operação
1. Abra a extensão e importe uma planilha revisada.
2. Confira os telefones e o texto de cada contato.
3. Ajuste as regras operacionais se necessário e ative a fila.
4. Clique em "Abrir próximo WhatsApp".
5. Confira nome/número e conteúdo na conversa aberta.
6. Clique em Enviar manualmente no WhatsApp, se a mensagem estiver correta.
7. Volte à extensão e marque como enviado; se não for enviar, use Pular.

O status "Marcado enviado" é uma anotação manual e não confirma entrega ou leitura. A abertura da conversa é registrada mesmo se a mensagem não for enviada.

## Controles padrão
- Intervalo mínimo entre aberturas: 180 segundos.
- Limite operacional local: 5 aberturas por hora e 20 por dia.
- Janela: 08:00–17:30.
- Segunda a sexta.
- Fila inicia pausada.

Esses controles são configurações internas de organização e não são limites oficiais do WhatsApp, não garantem ausência de bloqueios e não devem ser usados para contornar sistemas de proteção ou políticas da plataforma.

## Segurança e limitações
- Não envia mensagens automaticamente e não clica no botão Enviar.
- Não injeta scripts no WhatsApp Web nem usa endpoints privados, QR automation, técnicas anti-detecção ou promessas anti-ban.
- Não extrai contatos de grupos.
- A extensão não substitui os requisitos da LGPD nem as políticas do WhatsApp.
- Os dados permanecem no armazenamento local do Chrome; proteja o acesso ao Windows e ao perfil do navegador.
- Para campanhas empresariais automatizadas ou em escala, avalie a WhatsApp Business Platform oficial.

## Instalação
1. No Chrome, abra chrome://extensions.
2. Ative Modo do desenvolvedor.
3. Clique em Carregar sem compactação.
4. Selecione a pasta Nacional-Sender.
5. Fixe a extensão na barra do navegador, se desejar.

O Chrome exige que o usuário carregue a extensão manualmente; este pacote não instala silenciosamente.

## Arquivos
- manifest.json: manifesto MV3 e permissão de armazenamento local.
- popup.html / style.css: interface.
- popup.js: importação, fila, validação e controles.
- xlsx.full.min.js: leitura local de planilhas Excel.
- MODELO-IMPORTACAO.xlsx: planilha-base.
