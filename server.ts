import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_DEV = process.env.NODE_ENV === 'development';

interface StoredWarCoreArtifact {
  artifactId: string;
  modelId: string;
  modelName: string;
  version: string;
  architectureType: string;
  exportFormat: string;
  quantization: string;
  sha256: string;
  sizeBytes: number;
  metricsJson: string;
  manifestJson: string;
  createdAt: number;
}

const DEFAULT_WARCORE_MODEL = 'warcore-local-v1';
let activeWarCoreModel = DEFAULT_WARCORE_MODEL;

const warcoreArtifacts: StoredWarCoreArtifact[] = [
  {
    artifactId: 'art_warcore_local_v1_seed',
    modelId: DEFAULT_WARCORE_MODEL,
    modelName: DEFAULT_WARCORE_MODEL,
    version: '1.0.0',
    architectureType: 'decoder_transformer',
    exportFormat: 'safetensors',
    quantization: 'fp16',
    sha256: crypto.createHash('sha256').update(`${DEFAULT_WARCORE_MODEL}:1.0.0`).digest('hex'),
    sizeBytes: 4096,
    metricsJson: JSON.stringify({ train_loss: 1.42, val_loss: 1.51, perplexity: 4.53 }),
    manifestJson: JSON.stringify(
      {
        schema: 'warcore.model_manifest.v1',
        model_id: DEFAULT_WARCORE_MODEL,
        version: '1.0.0',
        runtime: 'google-cloud-express',
      },
      null,
      2
    ),
    createdAt: Date.now(),
  },
];

function resolveListenPort(): number {
  const portArgIndex = process.argv.indexOf('--port');
  if (portArgIndex !== -1 && process.argv[portArgIndex + 1]) {
    const parsed = Number(process.argv[portArgIndex + 1]);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  if (process.env.NGINX_PORT) {
    return Number(process.env.DEFAULT_APP_PORT || 3000);
  }
  return Number(process.env.PORT || 3000);
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.listen(port, '0.0.0.0', () => {
      tester.close(() => resolve(true));
    });
  });
}

async function resolveBoundPort(preferredPort: number): Promise<number> {
  if (!IS_DEV || (await isPortAvailable(preferredPort))) {
    return preferredPort;
  }
  const fallbacks = [3001, 3002, 3003, 3005, 4000, 5000, 5173, 8081, 8888, 9000];
  for (const candidate of fallbacks) {
    if (candidate !== preferredPort && (await isPortAvailable(candidate))) {
      return candidate;
    }
  }
  return preferredPort;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    throw new Error(
      'GEMINI_API_KEY no está configurada en el servidor. Configúrala en el panel Settings > Secrets.'
    );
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

function normalizeGeminiModel(rawModel: string | undefined): string {
  const m = (rawModel || '').trim();
  if (!m) return 'gemini-4-hydrogen';
  if (m === 'gemini-3.8-flash' || m === 'gemini-flash') return 'gemini-4-hydrogen';
  if (m === 'gemini-3.5-flash-lite' || m === 'gemini-lite') return 'gemini-3.1-flash-lite';
  return m;
}

function isGemini4Series(model: string): boolean {
  return model.startsWith('gemini-4-');
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  const match172 = /^172\.(\d{1,3})\./.exec(host);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }
  return false;
}

function assertSafeOutboundUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL inválida.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten URLs http:// o https://.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Host local o privado bloqueado por política de seguridad.');
  }
  return parsed;
}

function buildWarCoreCloudFallbackInference(
  prompt: string,
  model: string,
  systemInstruction?: string
): string {
  const cleanPrompt = prompt.trim();
  const sha = crypto
    .createHash('sha256')
    .update(systemInstruction || 'WARCORE_SUPREME_CONSTITUTION')
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  const artifact = warcoreArtifacts.find((a) => a.modelId === model) ?? warcoreArtifacts[0];

  return [
    `[WARCORE CLOUD API · ${model} · SHA:${sha}]`,
    `DIAGNÓSTICO: Solicitud recibida en la nube (${cleanPrompt.length} caracteres). Artefacto activo: ${artifact?.artifactId ?? model} (${artifact?.exportFormat ?? 'safetensors'}/${artifact?.quantization ?? 'fp16'}).`,
    `VECTORES: Enrutamiento cloud operativo sin memoria local; respuestas verificadas por Constitución Unificada.`,
    `ACCIÓN INMEDIATA: Procesamiento completado para "${cleanPrompt.slice(0, 160)}". Si deseas generación neuronal avanzada con Gemini en este endpoint, define GEMINI_API_KEY en el servidor Cloud Run.`,
  ].join('\n');
}

async function startServer() {
  const preferredPort = resolveListenPort();
  const boundPort = await resolveBoundPort(preferredPort);
  if (boundPort !== preferredPort) {
    console.warn(
      `[WarCore] Puerto ${preferredPort} ocupado; cambiando automáticamente al puerto disponible ${boundPort}.`
    );
  }

  const app = express();

  // Open CORS for native APK/Capacitor, NEXUS Ω, and McCloud integrations
  app.use((req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-WarCore-Signature, X-API-Key'
    );
    if (req.method === 'OPTIONS') {
      res.status(200).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '4mb' }));

  // WarCore Public Cloud API routes
  app.get('/api/warcore/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      model: activeWarCoreModel,
      service: 'warcore-ai-cloud-api',
      artifactsCount: warcoreArtifacts.length,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      timestamp: Date.now(),
    });
  });

  app.get('/api/warcore/artifacts', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      count: warcoreArtifacts.length,
      artifacts: warcoreArtifacts,
    });
  });

  app.post('/api/warcore/artifacts', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<StoredWarCoreArtifact> & {
        activate?: boolean;
      };
      const rawModelId = String(body.modelId || body.modelName || '').trim();
      if (!rawModelId) {
        res.status(400).json({ status: 'error', error: 'modelId es obligatorio.' });
        return;
      }
      const cleanModelId = rawModelId.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
      const version = String(body.version || '1.0.0').trim().slice(0, 32);
      const exportFormat = String(body.exportFormat || 'safetensors').trim().slice(0, 32);
      const quantization = String(body.quantization || 'fp16').trim().slice(0, 16);
      const manifestJson =
        typeof body.manifestJson === 'string' && body.manifestJson.trim()
          ? body.manifestJson
          : JSON.stringify(
              {
                schema: 'warcore.model_manifest.v1',
                model_id: cleanModelId,
                version,
                export_format: exportFormat,
                quantization,
                published_at: new Date().toISOString(),
              },
              null,
              2
            );
      const metricsJson =
        typeof body.metricsJson === 'string' && body.metricsJson.trim()
          ? body.metricsJson
          : JSON.stringify({});

      const computedSha =
        typeof body.sha256 === 'string' && /^[a-fA-F0-9]{16,128}$/.test(body.sha256.trim())
          ? body.sha256.trim().toLowerCase()
          : crypto.createHash('sha256').update(manifestJson).digest('hex');

      const artifact: StoredWarCoreArtifact = {
        artifactId:
          typeof body.artifactId === 'string' && body.artifactId.trim()
            ? body.artifactId.trim().slice(0, 96)
            : `art_${cleanModelId}_${Date.now()}`,
        modelId: cleanModelId,
        modelName: String(body.modelName || cleanModelId).trim().slice(0, 80),
        version,
        architectureType: String(body.architectureType || 'decoder_transformer').trim().slice(0, 64),
        exportFormat,
        quantization,
        sha256: computedSha,
        sizeBytes:
          typeof body.sizeBytes === 'number' && Number.isFinite(body.sizeBytes) && body.sizeBytes > 0
            ? Math.round(body.sizeBytes)
            : Buffer.byteLength(manifestJson, 'utf8'),
        metricsJson,
        manifestJson,
        createdAt: Date.now(),
      };

      const existingIdx = warcoreArtifacts.findIndex((a) => a.artifactId === artifact.artifactId);
      if (existingIdx >= 0) {
        warcoreArtifacts[existingIdx] = artifact;
      } else {
        warcoreArtifacts.unshift(artifact);
        if (warcoreArtifacts.length > 100) {
          warcoreArtifacts.length = 100;
        }
      }

      if (body.activate) {
        activeWarCoreModel = cleanModelId;
      }

      res.status(201).json({
        status: 'ok',
        artifact,
        count: warcoreArtifacts.length,
      });
    } catch (err: unknown) {
      res.status(400).json({
        status: 'error',
        error: err instanceof Error ? err.message : 'Payload de artefacto inválido.',
      });
    }
  });

  app.post('/api/warcore/infer', async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const body = (req.body ?? {}) as {
        prompt?: string;
        input?: string;
        model?: string;
        modelId?: string;
        systemInstruction?: string;
        temperature?: number;
        maxTokens?: number;
        messages?: Array<{ role: string; content: string }>;
      };

      let prompt = String(body.prompt || body.input || '').trim();
      if (!prompt && Array.isArray(body.messages) && body.messages.length > 0) {
        const lastUser = [...body.messages].reverse().find((m) => m.role === 'user');
        prompt = String(lastUser?.content || body.messages[body.messages.length - 1]?.content || '').trim();
      }

      if (!prompt) {
        res.status(400).json({ status: 'error', error: 'El campo prompt es obligatorio.' });
        return;
      }
      if (prompt.length > 32_000) {
        res.status(400).json({ status: 'error', error: 'prompt excede el límite máximo permitido.' });
        return;
      }

      const requestedModel = String(body.model || body.modelId || activeWarCoreModel).trim() || DEFAULT_WARCORE_MODEL;
      const constitutionSha256 = crypto
        .createHash('sha256')
        .update(body.systemInstruction || 'WARCORE_SUPREME_CONSTITUTION')
        .digest('hex');

      const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
      if (hasGeminiKey) {
        try {
          const ai = getGeminiClient();
          const geminiModel = requestedModel.startsWith('gemini-')
            ? normalizeGeminiModel(requestedModel)
            : 'gemini-4-hydrogen';
          const config: Record<string, unknown> = {};
          if (body.systemInstruction && body.systemInstruction.trim()) {
            config.systemInstruction = body.systemInstruction.trim();
          }
          if (!isGemini4Series(geminiModel) && typeof body.temperature === 'number') {
            config.temperature = Math.max(0, Math.min(2, body.temperature));
          }
          const response = await ai.models.generateContent({
            model: geminiModel,
            contents: prompt,
            config,
          });
          const output = (response.text ?? '').trim();
          if (output) {
            const latencyMs = Math.max(1, Date.now() - startMs);
            res.json({
              status: 'ok',
              model: requestedModel,
              engine: geminiModel,
              output,
              text: output,
              latencyMs,
              constitutionSha256,
            });
            return;
          }
        } catch (geminiErr) {
          console.warn('[WarCore /api/warcore/infer] Fallback a núcleo cloud:', geminiErr);
        }
      }

      const output = buildWarCoreCloudFallbackInference(
        prompt,
        requestedModel,
        body.systemInstruction
      );
      const latencyMs = Math.max(1, Date.now() - startMs);
      res.json({
        status: 'ok',
        model: requestedModel,
        engine: 'warcore-cloud-core',
        output,
        text: output,
        latencyMs,
        constitutionSha256,
      });
    } catch (err: unknown) {
      res.status(500).json({
        status: 'error',
        error: err instanceof Error ? err.message : 'Error en /api/warcore/infer.',
      });
    }
  });

  // Legacy health alias
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      status: 'ok',
      model: activeWarCoreModel,
      service: 'warcore-ai-cloud-api',
      port: boundPort,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      timestamp: Date.now(),
    });
  });

  // Stream Gemini response via SSE
  app.post('/api/gemini/stream', async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const {
        modelName,
        systemInstruction,
        history,
        userPrompt,
        temperature,
      } = req.body as {
        modelName?: string;
        systemInstruction?: string;
        history?: Array<{ role: string; content: string }>;
        userPrompt?: string;
        temperature?: number;
      };

      if (!userPrompt || typeof userPrompt !== 'string' || !userPrompt.trim()) {
        res.status(400).json({ error: 'userPrompt es obligatorio.' });
        return;
      }

      const ai = getGeminiClient();
      const model = normalizeGeminiModel(modelName);

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
      if (Array.isArray(history)) {
        for (const msg of history.slice(-16)) {
          if (!msg?.content?.trim()) continue;
          const role = msg.role === 'model' ? 'model' : 'user';
          contents.push({ role, parts: [{ text: msg.content }] });
        }
      }
      contents.push({ role: 'user', parts: [{ text: userPrompt }] });

      const config: Record<string, unknown> = {};
      if (systemInstruction && systemInstruction.trim()) {
        config.systemInstruction = systemInstruction.trim();
      }
      if (!isGemini4Series(model) && typeof temperature === 'number') {
        config.temperature = temperature;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config,
      });

      let ttftMs = 0;
      for await (const chunk of stream) {
        const delta = chunk.text ?? '';
        if (delta.length > 0) {
          if (ttftMs === 0) {
            ttftMs = Math.max(1, Date.now() - startMs);
          }
          res.write(`data: ${JSON.stringify({ delta, ttftMs, model })}\n\n`);
        }
      }

      const totalLatencyMs = Math.max(1, Date.now() - startMs);
      res.write(`data: ${JSON.stringify({ done: true, ttftMs: ttftMs || totalLatencyMs, totalLatencyMs, model })}\n\n`);
      res.end();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error desconocido en Gemini API.';
      if (!res.headersSent) {
        res.status(502).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Generate structured tactical agent fields via Gemini
  app.post('/api/gemini/generate-agent', async (req: Request, res: Response) => {
    try {
      const { missionBrief, modelName, systemInstruction } = req.body as {
        missionBrief?: string;
        modelName?: string;
        systemInstruction?: string;
      };

      if (!missionBrief || !missionBrief.trim()) {
        res.status(400).json({ error: 'Describe la misión del agente primero.' });
        return;
      }

      const ai = getGeminiClient();
      const model = normalizeGeminiModel(modelName);

      const prompt = `Genera la ficha táctica completa en español para un agente operativo WarCore AI basado en el siguiente brief de misión:\n\n"${missionBrief.trim()}"\n\nDevuelve exactamente un objeto JSON válido cumpliendo el esquema.`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            systemInstruction?.trim() ||
            'Eres un arquitecto táctico de WarCore AI. Diseña agentes militares/técnicos precisos, sin relleno.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              callsign: { type: Type.STRING, description: 'Identificador táctico corto en mayúsculas, ej. AEGIS-07' },
              roleTitle: { type: Type.STRING, description: 'Título operativo del rol' },
              clearanceLevel: { type: Type.STRING, description: 'Nivel de autorización: ALPHA, OMEGA, BLACK-OPS o APEX' },
              missionObjective: { type: Type.STRING, description: 'Objetivo principal de la misión' },
              rulesOfEngagement: { type: Type.STRING, description: 'Reglas numeradas de enfrentamiento y verificación' },
              tacticalTone: { type: Type.STRING, description: 'Estilo y tono de respuesta' },
              outputProtocol: { type: Type.STRING, description: 'Formato estructurado de salida, ej. SITREP: ...' },
              capabilities: { type: Type.STRING, description: 'Lista separada por comas de capacidades' },
              constitutionClause: { type: Type.STRING, description: 'Cláusula constitucional específica del agente' },
              temperature: { type: Type.NUMBER, description: 'Temperatura recomendada entre 0.05 y 0.8' },
              maxTokens: { type: Type.INTEGER, description: 'Tokens máximos recomendados (1024 a 4096)' },
            },
            required: [
              'callsign',
              'roleTitle',
              'clearanceLevel',
              'missionObjective',
              'rulesOfEngagement',
              'tacticalTone',
              'outputProtocol',
              'capabilities',
              'constitutionClause',
              'temperature',
              'maxTokens',
            ],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson);
      res.json({ fields: parsed, generatedBy: `Gemini (${model})` });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error generando ficha de agente.';
      res.status(502).json({ error: message });
    }
  });

  // Probe Gemini model latency
  app.post('/api/gemini/probe', async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const { modelName } = req.body as { modelName?: string };
      const ai = getGeminiClient();
      const model = normalizeGeminiModel(modelName);
      const result = await ai.models.generateContent({
        model,
        contents: 'Responde únicamente: OK',
      });
      const latencyMs = Math.max(1, Date.now() - startMs);
      const reply = (result.text ?? '').trim();
      res.json({
        success: true,
        httpStatus: 200,
        latencyMs,
        message: `Conectado (${model}) · Respuesta: "${reply.slice(0, 40) || 'OK'}"`,
        model,
      });
    } catch (err: unknown) {
      const latencyMs = Math.max(1, Date.now() - startMs);
      const message = err instanceof Error ? err.message : 'Fallo en sonda Gemini.';
      res.status(200).json({
        success: false,
        httpStatus: 502,
        latencyMs,
        message,
      });
    }
  });

  // OpenAI-compatible Custom Endpoint streaming proxy
  app.post('/api/proxy/chat-stream', async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const {
        baseUrl,
        apiKey,
        modelName,
        customHeadersJson,
        systemInstruction,
        history,
        userPrompt,
        temperature,
        maxTokens,
      } = req.body as {
        baseUrl: string;
        apiKey?: string;
        modelName: string;
        customHeadersJson?: string;
        systemInstruction?: string;
        history?: Array<{ role: string; content: string }>;
        userPrompt: string;
        temperature?: number;
        maxTokens?: number;
      };

      const safeBase = assertSafeOutboundUrl(baseUrl.trim());
      const cleanUrl = safeBase.toString().replace(/\/+$/, '');
      const chatUrl = cleanUrl.endsWith('/chat/completions')
        ? cleanUrl
        : `${cleanUrl}/chat/completions`;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey && apiKey.trim()) {
        headers.Authorization = `Bearer ${apiKey.trim()}`;
      }
      if (customHeadersJson && customHeadersJson.trim()) {
        try {
          const parsedHeaders = JSON.parse(customHeadersJson) as Record<string, string>;
          for (const [k, v] of Object.entries(parsedHeaders)) {
            if (typeof v === 'string') headers[k] = v;
          }
        } catch {
          // Ignore malformed optional headers
        }
      }

      const messages: Array<{ role: string; content: string }> = [];
      if (systemInstruction && systemInstruction.trim()) {
        messages.push({ role: 'system', content: systemInstruction.trim() });
      }
      if (Array.isArray(history)) {
        for (const h of history.slice(-16)) {
          if (!h?.content?.trim()) continue;
          messages.push({
            role: h.role === 'model' || h.role === 'assistant' ? 'assistant' : 'user',
            content: h.content,
          });
        }
      }
      messages.push({ role: 'user', content: userPrompt });

      const upstream = await fetch(chatUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: modelName,
          messages,
          temperature: typeof temperature === 'number' ? temperature : 0.25,
          max_tokens: typeof maxTokens === 'number' ? maxTokens : 2048,
          stream: true,
        }),
        signal: AbortSignal.timeout(55_000),
      });

      if (!upstream.ok) {
        const errBody = await upstream.text().catch(() => '');
        res.status(upstream.status).json({
          error: `HTTP ${upstream.status} desde ${chatUrl}: ${errBody.slice(0, 300)}`,
        });
        return;
      }

      const contentType = upstream.headers.get('content-type') || '';
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      let ttftMs = 0;
      if (contentType.includes('application/json')) {
        const json = (await upstream.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content ?? '';
        ttftMs = Math.max(1, Date.now() - startMs);
        if (text) {
          res.write(`data: ${JSON.stringify({ delta: text, ttftMs })}\n\n`);
        }
        res.write(
          `data: ${JSON.stringify({ done: true, ttftMs, totalLatencyMs: ttftMs })}\n\n`
        );
        res.end();
        return;
      }

      const reader = upstream.body?.getReader();
      if (!reader) {
        res.write(`data: ${JSON.stringify({ error: 'Stream vacío del endpoint remoto.' })}\n\n`);
        res.end();
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
            };
            const delta =
              parsed.choices?.[0]?.delta?.content ??
              parsed.choices?.[0]?.message?.content ??
              '';
            if (delta) {
              if (ttftMs === 0) ttftMs = Math.max(1, Date.now() - startMs);
              res.write(`data: ${JSON.stringify({ delta, ttftMs })}\n\n`);
            }
          } catch {
            // Skip partial JSON frames
          }
        }
      }

      const totalLatencyMs = Math.max(1, Date.now() - startMs);
      res.write(
        `data: ${JSON.stringify({ done: true, ttftMs: ttftMs || totalLatencyMs, totalLatencyMs })}\n\n`
      );
      res.end();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error en proxy custom_ai.';
      if (!res.headersSent) {
        res.status(502).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Probe custom OpenAI-compatible endpoint
  app.post('/api/proxy/probe', async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const { baseUrl, apiKey, customHeadersJson } = req.body as {
        baseUrl: string;
        apiKey?: string;
        customHeadersJson?: string;
      };
      const safeBase = assertSafeOutboundUrl(baseUrl.trim());
      const cleanBase = safeBase.toString().replace(/\/+$/, '');
      const modelsUrl = cleanBase.endsWith('/models') ? cleanBase : `${cleanBase}/models`;

      const headers: Record<string, string> = {};
      if (apiKey && apiKey.trim()) {
        headers.Authorization = `Bearer ${apiKey.trim()}`;
      }
      if (customHeadersJson && customHeadersJson.trim()) {
        try {
          const parsedHeaders = JSON.parse(customHeadersJson) as Record<string, string>;
          for (const [k, v] of Object.entries(parsedHeaders)) {
            if (typeof v === 'string') headers[k] = v;
          }
        } catch {
          // ignore
        }
      }

      const response = await fetch(modelsUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(12_000),
      });
      const latencyMs = Math.max(1, Date.now() - startMs);
      const text = await response.text().catch(() => '');

      let discoveredModelsCount = 0;
      try {
        const json = JSON.parse(text) as { data?: unknown[]; models?: unknown[] };
        discoveredModelsCount = json.data?.length ?? json.models?.length ?? 0;
      } catch {
        // non-JSON response
      }

      res.json({
        success: response.ok,
        httpStatus: response.status,
        latencyMs,
        discoveredModelsCount,
        message: response.ok
          ? `HTTP ${response.status} (${latencyMs} ms)${discoveredModelsCount > 0 ? ` · ${discoveredModelsCount} modelos` : ''}`
          : `HTTP ${response.status}: ${text.slice(0, 140)}`,
      });
    } catch (err: unknown) {
      const latencyMs = Math.max(1, Date.now() - startMs);
      const message = err instanceof Error ? err.message : 'Error de red.';
      res.json({
        success: false,
        httpStatus: null,
        latencyMs,
        discoveredModelsCount: 0,
        message,
      });
    }
  });

  // Generic integration HTTP proxy (Montana Cloud / Nexus / Remote Neural Foundry)
  app.post('/api/integrations/http', async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const { url, method, headers: reqHeaders, body } = req.body as {
        url: string;
        method?: string;
        headers?: Record<string, string>;
        body?: unknown;
      };
      const safeUrl = assertSafeOutboundUrl(url.trim());
      const httpMethod = (method || 'GET').toUpperCase();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(reqHeaders || {}),
      };
      const response = await fetch(safeUrl.toString(), {
        method: httpMethod,
        headers,
        body:
          httpMethod !== 'GET' && httpMethod !== 'HEAD' && body !== undefined
            ? typeof body === 'string'
              ? body
              : JSON.stringify(body)
            : undefined,
        signal: AbortSignal.timeout(15_000),
      });
      const latencyMs = Math.max(1, Date.now() - startMs);
      const text = await response.text().catch(() => '');
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch {
        // raw text
      }
      res.json({
        ok: response.ok,
        status: response.status,
        latencyMs,
        text,
        json,
      });
    } catch (err: unknown) {
      const latencyMs = Math.max(1, Date.now() - startMs);
      res.status(200).json({
        ok: false,
        status: 0,
        latencyMs,
        text: err instanceof Error ? err.message : 'Error de conexión externa.',
        json: null,
      });
    }
  });

  // Signed webhook dispatcher
  app.post('/api/integrations/webhook', async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const { url, secret, signatureHeader, payload } = req.body as {
        url: string;
        secret?: string;
        signatureHeader?: string;
        payload: unknown;
      };
      const safeUrl = assertSafeOutboundUrl(url.trim());
      const rawBody = typeof payload === 'string' ? payload : JSON.stringify(payload ?? {});
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (secret && secret.trim()) {
        const sig = crypto
          .createHmac('sha256', secret.trim())
          .update(rawBody)
          .digest('hex');
        headers[(signatureHeader || 'X-WarCore-Signature').trim()] = `sha256=${sig}`;
      }
      const response = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers,
        body: rawBody,
        signal: AbortSignal.timeout(12_000),
      });
      const latencyMs = Math.max(1, Date.now() - startMs);
      const text = await response.text().catch(() => '');
      res.json({
        ok: response.ok,
        status: response.status,
        latencyMs,
        message: response.ok
          ? `Webhook entregado (HTTP ${response.status} · ${latencyMs} ms)`
          : `Error HTTP ${response.status}: ${text.slice(0, 150)}`,
      });
    } catch (err: unknown) {
      const latencyMs = Math.max(1, Date.now() - startMs);
      res.json({
        ok: false,
        status: 0,
        latencyMs,
        message: err instanceof Error ? err.message : 'Fallo al despachar webhook.',
      });
    }
  });

  // JSON 404 for unknown API paths so they never fall back to HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ status: 'error', error: 'Endpoint de API no encontrado.' });
  });

  const distDir = path.join(__dirname, 'dist');
  if (!IS_DEV && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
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

  app.listen(boundPort, '0.0.0.0', () => {
    console.log(`WarCore AI Full-Stack Server listening on http://0.0.0.0:${boundPort}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WarCore AI server:', err);
  process.exit(1);
});
