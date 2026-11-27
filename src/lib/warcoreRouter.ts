import type {
  AgentEntity,
  ConstitutionConfig,
  CustomEndpointEntity,
  EngineRoute,
  FoundryModelInfo,
  GEMINI_PRESETS,
  GeneratedAgentFields,
  KnowledgeTriple,
  MemoryEntry,
  MissionMessageEntity,
  ProbeResult,
  RouteExecutionMeta,
} from '../types/warcore';
import { GEMINI_PRESETS as PRESETS_LIST } from '../types/warcore';
import { compileConstitution } from './constitution';
import { runCognitivePipeline } from './cognitivePipeline';
import { LocalBpeTokenizer } from './bpeTokenizer';
import { LocalTransformerLM } from './transformerLM';

export function resolveAllRoutes(params: {
  endpoints: CustomEndpointEntity[];
  customGeminiModelId: string;
  neuralFoundryUrl: string;
  neuralInferenceToken: string;
  isLocalFoundryMode: boolean;
  deployedLocalModelId: string | null;
}): EngineRoute[] {
  const geminiRoutes: EngineRoute[] = PRESETS_LIST.map((p) => ({
    kind: 'GEMINI_AI_LOGIC',
    routeId: `gemini:${p.modelId}`,
    displayLabel: `${p.displayName} (${p.tierBadge.split('/')[0].trim()})`,
    modelName: p.modelId,
  }));

  const customGem = params.customGeminiModelId.trim();
  if (customGem && !PRESETS_LIST.some((p) => p.modelId === customGem)) {
    geminiRoutes.push({
      kind: 'GEMINI_AI_LOGIC',
      routeId: `gemini:${customGem}`,
      displayLabel: `Gemini (${customGem})`,
      modelName: customGem,
    });
  }

  const neuralRoute: EngineRoute = {
    kind: 'WARCORE_NEURAL_CORE',
    routeId: 'neural_core:WARCORE-NEURAL-CORE',
    modelName: 'WARCORE-NEURAL-CORE',
    baseUrl: params.neuralFoundryUrl,
    inferenceToken: params.neuralInferenceToken,
    isLocalMode: params.isLocalFoundryMode,
    deployedLocalModelId: params.deployedLocalModelId,
    displayLabel: params.isLocalFoundryMode
      ? params.deployedLocalModelId
        ? `WARCORE-NEURAL-CORE (Local: ${params.deployedLocalModelId})`
        : 'WARCORE-NEURAL-CORE (Local)'
      : 'WARCORE-NEURAL-CORE (Remoto)',
  };

  const customRoutes: EngineRoute[] = params.endpoints.map((ep) => ({
    kind: 'CUSTOM_AI',
    routeId: `custom:${ep.id}`,
    displayLabel: `${ep.name} (${ep.modelName})`,
    modelName: ep.modelName,
    endpointId: ep.id,
    presetId: ep.presetId,
    endpointName: ep.name,
    baseUrl: ep.baseUrl,
    apiKey: ep.apiKey,
    customHeadersJson: ep.customHeadersJson,
  }));

  return [...geminiRoutes, neuralRoute, ...customRoutes];
}

export function findRouteById(
  routeId: string,
  allRoutes: EngineRoute[]
): EngineRoute | null {
  const found = allRoutes.find((r) => r.routeId === routeId);
  if (found) return found;
  if (routeId.startsWith('gemini:')) {
    const modelName = routeId.slice('gemini:'.length).trim();
    if (modelName) {
      return {
        kind: 'GEMINI_AI_LOGIC',
        routeId: `gemini:${modelName}`,
        displayLabel: `Gemini (${modelName})`,
        modelName,
      };
    }
  }
  return null;
}

export function buildExecutionChain(
  primary: EngineRoute,
  fallback: EngineRoute | null,
  autoFallbackEnabled: boolean
): EngineRoute[] {
  if (!autoFallbackEnabled) return [primary];
  const chain: EngineRoute[] = [primary];
  if (fallback && !chain.some((r) => r.routeId === fallback.routeId)) {
    chain.push(fallback);
  }
  const guaranteedFree: EngineRoute[] = [
    {
      kind: 'GEMINI_AI_LOGIC',
      routeId: 'gemini:gemini-4-hydrogen',
      displayLabel: 'Gemini 4 Hydrogen (Gratis)',
      modelName: 'gemini-4-hydrogen',
    },
    {
      kind: 'GEMINI_AI_LOGIC',
      routeId: 'gemini:gemini-3.1-flash-lite',
      displayLabel: 'Gemini 3.1 Flash-Lite (Gratis)',
      modelName: 'gemini-3.1-flash-lite',
    },
  ];
  for (const g of guaranteedFree) {
    if (!chain.some((r) => r.routeId === g.routeId)) {
      chain.push(g);
    }
  }
  return chain;
}

async function consumeSseStream(
  response: Response,
  onDelta: (delta: string, ttftMs: number) => void,
  signal?: AbortSignal
): Promise<{ fullText: string; ttftMs: number; totalLatencyMs: number }> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Stream HTTP vacío.');
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let ttftMs = 0;
  let totalLatencyMs = 0;

  while (true) {
    if (signal?.aborted) {
      await reader.cancel();
      throw new DOMException('Aborted', 'AbortError');
    }
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      const parsed = JSON.parse(payload) as {
        delta?: string;
        ttftMs?: number;
        totalLatencyMs?: number;
        done?: boolean;
        error?: string;
      };
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.delta) {
        if (ttftMs === 0) ttftMs = parsed.ttftMs ?? 1;
        fullText += parsed.delta;
        onDelta(parsed.delta, ttftMs);
      }
      if (parsed.done) {
        totalLatencyMs = parsed.totalLatencyMs ?? ttftMs;
      }
    }
  }
  return { fullText: fullText.trim(), ttftMs, totalLatencyMs };
}

export interface LocalFoundryRuntimeContext {
  deployedModel: FoundryModelInfo | null;
  lm: LocalTransformerLM | null;
  tokenizer: LocalBpeTokenizer | null;
  useCognitiveArchitecture: boolean;
  knowledgeTriples: KnowledgeTriple[];
  memories: MemoryEntry[];
  onRecordMemory?: (entry: MemoryEntry) => void;
}

export async function executeRouteWithFallback(params: {
  primaryRoute: EngineRoute;
  fallbackRoute: EngineRoute | null;
  autoFallbackEnabled: boolean;
  constitution: ConstitutionConfig;
  agent: AgentEntity | null;
  history: MissionMessageEntity[];
  userPrompt: string;
  localFoundry: LocalFoundryRuntimeContext;
  signal?: AbortSignal;
  onAttemptStarted?: (route: EngineRoute, isFallback: boolean, sha: string) => void;
  onFailover?: (from: EngineRoute, reason: string, to: EngineRoute) => void;
  onTextChunk?: (accumulatedText: string, route: EngineRoute, ttftMs: number) => void;
}): Promise<{ fullText: string; meta: RouteExecutionMeta }> {
  const compiled = compileConstitution(params.constitution, params.agent);
  const temperature = params.agent?.temperature ?? 0.25;
  const maxTokens = params.agent?.maxTokens ?? 2048;

  const chain = buildExecutionChain(
    params.primaryRoute,
    params.fallbackRoute,
    params.autoFallbackEnabled
  );

  const failureTrace: string[] = [];
  let previousFailedRoute: EngineRoute | null = null;
  let previousFailureReason: string | null = null;

  for (let i = 0; i < chain.length; i++) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const route = chain[i];
    const isFallback = i > 0;

    if (isFallback && previousFailedRoute && previousFailureReason) {
      params.onFailover?.(previousFailedRoute, previousFailureReason, route);
    }
    params.onAttemptStarted?.(route, isFallback, compiled.sha256Hex);

    const startMs = Date.now();
    let buffer = '';
    let ttftMs = 0;

    try {
      if (route.kind === 'GEMINI_AI_LOGIC') {
        const res = await fetch('/api/gemini/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: params.signal,
          body: JSON.stringify({
            modelName: route.modelName,
            systemInstruction: compiled.fullText,
            history: params.history
              .filter((m) => m.role === 'user' || m.role === 'model')
              .map((m) => ({ role: m.role, content: m.content })),
            userPrompt: params.userPrompt,
            temperature,
            maxTokens,
          }),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `HTTP ${res.status} en Gemini (${route.modelName})`);
        }
        const streamRes = await consumeSseStream(
          res,
          (delta, firstMs) => {
            if (ttftMs === 0) ttftMs = firstMs;
            buffer += delta;
            params.onTextChunk?.(buffer, route, ttftMs);
          },
          params.signal
        );
        buffer = streamRes.fullText;
        ttftMs = streamRes.ttftMs || Date.now() - startMs;
      } else if (route.kind === 'CUSTOM_AI') {
        const res = await fetch('/api/proxy/chat-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: params.signal,
          body: JSON.stringify({
            baseUrl: route.baseUrl,
            apiKey: route.apiKey,
            modelName: route.modelName,
            customHeadersJson: route.customHeadersJson,
            systemInstruction: compiled.fullText,
            history: params.history
              .filter((m) => m.role === 'user' || m.role === 'model')
              .map((m) => ({ role: m.role, content: m.content })),
            userPrompt: params.userPrompt,
            temperature,
            maxTokens,
          }),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `HTTP ${res.status} en ${route.displayLabel}`);
        }
        const streamRes = await consumeSseStream(
          res,
          (delta, firstMs) => {
            if (ttftMs === 0) ttftMs = firstMs;
            buffer += delta;
            params.onTextChunk?.(buffer, route, ttftMs);
          },
          params.signal
        );
        buffer = streamRes.fullText;
        ttftMs = streamRes.ttftMs || Date.now() - startMs;
      } else {
        // WARCORE_NEURAL_CORE
        if (route.isLocalMode) {
          const { deployedModel, lm, tokenizer, useCognitiveArchitecture } = params.localFoundry;
          if (!deployedModel || !lm || !tokenizer) {
            throw new Error(
              'No hay ningún modelo desplegado en el Motor Local de Foundry. Ve a Foundry, entrena tu modelo y pulsa DESPLEGAR.'
            );
          }
          if (useCognitiveArchitecture) {
            const cog = runCognitivePipeline({
              systemConstitution: compiled.fullText,
              userPrompt: params.userPrompt,
              deployedModel,
              lm,
              tokenizer,
              knowledgeTriples: params.localFoundry.knowledgeTriples,
              memories: params.localFoundry.memories,
              maxNewTokens: Math.min(96, maxTokens),
              temperature,
            });
            params.localFoundry.onRecordMemory?.(cog.newMemory);
            buffer = cog.finalAnswer;
          } else {
            const promptIds = tokenizer.encode(`Q: ${params.userPrompt.trim()}\nA:`, true, false);
            const maxCtx = Math.max(8, lm.contextLength - 8);
            const trimmed = promptIds.length > maxCtx ? promptIds.slice(promptIds.length - maxCtx) : promptIds;
            const outIds = lm.generate(trimmed, {
              maxNewTokens: Math.min(128, Math.max(16, maxTokens)),
              temperature,
              topK: 20,
              topP: 0.9,
              repetitionPenalty: 1.2,
            });
            buffer = tokenizer.decode(outIds).trim() || `[WARCORE-NEURAL-CORE '${deployedModel.modelId}': secuencia EOS temprana]`;
          }
          ttftMs = Math.max(1, Date.now() - startMs);
          params.onTextChunk?.(buffer, route, ttftMs);
        } else {
          const cleanBase = route.baseUrl.trim().replace(/\/+$/, '');
          if (!cleanBase) {
            throw new Error('WARCORE-NEURAL-CORE Remoto no tiene URL configurada en Neural Foundry.');
          }
          const res = await fetch('/api/proxy/chat-stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: params.signal,
            body: JSON.stringify({
              baseUrl: `${cleanBase}/v1`,
              apiKey: route.inferenceToken,
              modelName: 'WARCORE-NEURAL-CORE',
              systemInstruction: compiled.fullText,
              history: [],
              userPrompt: params.userPrompt,
              temperature,
              maxTokens,
            }),
          });
          if (!res.ok) {
            const errJson = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errJson.error || `HTTP ${res.status} en Neural Foundry remoto`);
          }
          const streamRes = await consumeSseStream(
            res,
            (delta, firstMs) => {
              if (ttftMs === 0) ttftMs = firstMs;
              buffer += delta;
              params.onTextChunk?.(buffer, route, ttftMs);
            },
            params.signal
          );
          buffer = streamRes.fullText;
          ttftMs = streamRes.ttftMs || Date.now() - startMs;
        }
      }

      const finalText = buffer.trim();
      if (!finalText) {
        throw new Error(`El modelo ${route.modelName} devolvió una respuesta vacía.`);
      }
      const totalLatencyMs = Math.max(1, Date.now() - startMs);

      return {
        fullText: finalText,
        meta: {
          routeId: route.routeId,
          routeLabel: route.displayLabel,
          modelName: route.modelName,
          kind: route.kind,
          wasFallback: isFallback,
          fallbackFromLabel: previousFailedRoute?.displayLabel,
          fallbackReason: previousFailureReason ?? undefined,
          constitutionSha256: compiled.sha256Hex,
          ttftMs: ttftMs || totalLatencyMs,
          totalLatencyMs,
        },
      };
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      const msg = err instanceof Error ? err.message : `Error desconocido en ${route.displayLabel}`;
      failureTrace.push(`${route.displayLabel}: ${msg}`);
      previousFailedRoute = route;
      previousFailureReason = msg;
    }
  }

  throw new Error(`Todas las rutas fallaron:\n• ${failureTrace.join('\n• ')}`);
}

export async function generateAgentFieldsViaRouter(params: {
  missionBrief: string;
  preferredRoute: EngineRoute;
  constitution: ConstitutionConfig;
}): Promise<{ fields: GeneratedAgentFields; generatedBy: string }> {
  const compiled = compileConstitution(params.constitution, null);
  const preferredModel =
    params.preferredRoute.kind === 'GEMINI_AI_LOGIC'
      ? params.preferredRoute.modelName
      : 'gemini-4-hydrogen';

  const res = await fetch('/api/gemini/generate-agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      missionBrief: params.missionBrief,
      modelName: preferredModel,
      systemInstruction: compiled.fullText,
    }),
  });
  const data = (await res.json()) as {
    fields?: GeneratedAgentFields;
    generatedBy?: string;
    error?: string;
  };
  if (!res.ok || !data.fields) {
    throw new Error(data.error || 'Error generando campos del agente.');
  }
  return { fields: data.fields, generatedBy: data.generatedBy || 'Gemini' };
}

export async function probeGeminiModel(modelName: string): Promise<ProbeResult> {
  const res = await fetch('/api/gemini/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelName }),
  });
  return (await res.json()) as ProbeResult;
}

export async function probeCustomEndpoint(endpoint: CustomEndpointEntity): Promise<ProbeResult> {
  const res = await fetch('/api/proxy/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseUrl: endpoint.baseUrl,
      apiKey: endpoint.apiKey,
      customHeadersJson: endpoint.customHeadersJson,
    }),
  });
  return (await res.json()) as ProbeResult;
}
