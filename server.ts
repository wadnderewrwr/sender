import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface RewriteRequestBody {
  baseMessage?: string;
  contactName?: string;
  contactPhone?: string;
  previousVariations?: string[];
  tone?: string;
}

interface RewriteResult {
  analysis: string;
  rewrittenMessage: string;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no ambiente do servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function rewriteMessageWithAI(payload: RewriteRequestBody): Promise<RewriteResult> {
  const baseMessage = String(payload.baseMessage ?? '').trim();
  if (!baseMessage) {
    throw new Error('Informe o texto base da mensagem para a IA analisar.');
  }
  if (baseMessage.length > 4000) {
    throw new Error('O texto da mensagem excede o limite de 4000 caracteres.');
  }

  const ai = createGeminiClient();
  const previous = Array.isArray(payload.previousVariations)
    ? payload.previousVariations
        .map((v) => String(v ?? '').trim())
        .filter(Boolean)
        .slice(-5)
    : [];

  const contactName = String(payload.contactName ?? '').trim();
  const contactPhone = String(payload.contactPhone ?? '').trim();
  const tone = String(payload.tone ?? 'cordial e profissional').trim();

  const promptParts = [
    'Analise a mensagem original abaixo e gere uma nova versão em português do Brasil para enviar ao próximo cliente.',
    `Tom desejado: ${tone}.`,
    contactName ? `Nome do destinatário atual: ${contactName}.` : 'Destinatário sem nome informado.',
    contactPhone ? `Telefone do destinatário atual: ${contactPhone}.` : '',
    `Mensagem original:\n"""\n${baseMessage}\n"""`,
    previous.length > 0
      ? `Variações já usadas anteriormente (NÃO repita a mesma abertura nem a mesma estrutura):\n${previous
          .map((v, i) => `${i + 1}. ${v}`)
          .join('\n')}`
      : '',
  ].filter(Boolean);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: promptParts.join('\n\n'),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Você é um especialista em comunicação comercial via WhatsApp no Brasil. ' +
        'Sua tarefa é analisar a intenção da mensagem original e reescrevê-la com palavras, saudação e estrutura diferentes para outro cliente, ' +
        'MAS sem perder o sentido, sem alterar preços, datas, links, promessas, nomes de empresa ou informações factuais. ' +
        'Se a mensagem original tiver {nome} ou {telefone} e o nome do destinatário for fornecido, personalize naturalmente; caso não seja fornecido, não invente nome. ' +
        'Mantenha o texto claro, natural, humano e conciso para WhatsApp (sem markdown complexo e sem aspas ao redor).',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          analysis: {
            type: Type.STRING,
            description:
              'Análise breve (1 frase em português) explicando o sentido preservado e o que foi variado.',
          },
          rewrittenMessage: {
            type: Type.STRING,
            description:
              'Mensagem reescrita pronta para enviar no WhatsApp, mantendo exatamente o mesmo sentido original.',
          },
        },
        required: ['analysis', 'rewrittenMessage'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('A IA retornou uma resposta vazia.');
  }

  let parsed: Partial<RewriteResult>;
  try {
    parsed = JSON.parse(rawText) as Partial<RewriteResult>;
  } catch {
    throw new Error('Falha ao interpretar resposta estruturada da IA.');
  }

  const rewrittenMessage = String(parsed.rewrittenMessage ?? '').trim();
  const analysis = String(parsed.analysis ?? 'Texto analisado e variado mantendo o sentido original.').trim();

  if (!rewrittenMessage) {
    throw new Error('A IA não retornou o texto reescrito.');
  }

  return { analysis, rewrittenMessage };
}

async function startServer() {
  const app = express();

  // Allow extension popup or same-origin calls to reach /api/ai/*
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/rewrite-message', async (req, res) => {
    try {
      const result = await rewriteMessageWithAI(req.body as RewriteRequestBody);
      res.json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Erro interno ao reescrever mensagem com IA.';
      const status =
        message.includes('GEMINI_API_KEY')
          ? 500
          : message.includes('Informe') || message.includes('excede')
            ? 400
            : 502;
      res.status(status).json({ error: message });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
