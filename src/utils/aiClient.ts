export interface RewriteMessageResponse {
  analysis: string;
  rewrittenMessage: string;
}

export async function requestAiRewrite(params: {
  baseMessage: string;
  contactName?: string;
  contactPhone?: string;
  previousVariations?: string[];
  tone?: string;
}): Promise<RewriteMessageResponse> {
  const response = await fetch('/api/ai/rewrite-message', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<
    RewriteMessageResponse & { error?: string }
  >;

  if (!response.ok) {
    throw new Error(
      data.error || `Falha ao analisar texto com IA (status ${response.status}).`
    );
  }

  if (!data.rewrittenMessage) {
    throw new Error('Resposta inválida do serviço de IA.');
  }

  return {
    analysis:
      data.analysis || 'Texto analisado e variado mantendo o mesmo sentido.',
    rewrittenMessage: data.rewrittenMessage,
  };
}
