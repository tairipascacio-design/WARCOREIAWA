import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentDraftForm,
  AgentEntity,
  ChatStreamState,
  ConstitutionConfig,
  CustomEndpointEntity,
  CustomProviderPreset,
  DuelArenaState,
  EngineRoute,
  EvaluationBenchmarkReport,
  ExportedArtifactEntity,
  FoundryEvalResult,
  FoundryExecutionMode,
  FoundryServiceHealth,
  FoundryTrainingMetrics,
  MissionMessageEntity,
  NeuralArchitectureSpec,
  NexusOutboxEntity,
  ToolExecutionRecord,
  WarCoreTab,
} from '../types/warcore';
import { LocalBpeTokenizer } from '../lib/bpeTokenizer';
import {
  assertKnowledgeTriple,
  evaluateAndRepairCoherence,
  runFoundryBenchmarkSuite,
} from '../lib/cognitivePipeline';
import {
  compileConstitution,
  DEFAULT_CONSTITUTION_CONFIG,
  sha256HexSync,
} from '../lib/constitution';
import {
  FOUNDATIONAL_CORPUS_TEXT,
  FOUNDATIONAL_DATASET_ID,
  FOUNDATIONAL_DATASET_NAME,
  FOUNDATIONAL_LICENSE,
  FOUNDATIONAL_PROVENANCE,
} from '../lib/foundationalCorpus';
import {
  apiUrl,
  fetchWarCoreArtifacts,
  fetchWarCoreHealth,
  inferWarCoreCloud,
  publishWarCoreArtifact,
} from '../lib/apiClient';
import {
  createInitialStore,
  type WarCoreRuntimeStore,
} from '../lib/storage';
import { LocalTransformerLM } from '../lib/transformerLM';
import {
  executeRouteWithFallback,
  findRouteById,
  generateAgentFieldsViaRouter,
  probeCustomEndpoint,
  probeGeminiModel,
  resolveAllRoutes,
} from '../lib/warcoreRouter';

const EMPTY_DRAFT: AgentDraftForm = {
  editingAgentId: 0,
  missionBriefInput: '',
  callsign: '',
  roleTitle: '',
  clearanceLevel: 'OMEGA',
  missionObjective: '',
  rulesOfEngagement: '',
  tacticalTone: 'Directo, militar, quirúrgico.',
  outputProtocol: 'SITREP: [DIAGNÓSTICO] -> [VECTORES] -> [ACCIÓN]',
  capabilities: '',
  constitutionClause: '',
  temperature: 0.25,
  maxTokens: 2048,
  assignedPrimaryRouteId: 'gemini:gemini-4-hydrogen',
  assignedFallbackRouteId: 'gemini:gemini-3.1-flash-lite',
};

export function useWarCoreStore() {
  const [store, setStore] = useState<WarCoreRuntimeStore>(() => createInitialStore());
  const [currentTab, setCurrentTab] = useState<WarCoreTab>('command');
  const [chatStreamState, setChatStreamState] = useState<ChatStreamState>({ status: 'idle' });
  const [agentGenState, setAgentGenState] = useState<{
    status: 'idle' | 'generating' | 'success' | 'error';
    label?: string;
    message?: string;
  }>({ status: 'idle' });
  const [agentDraft, setAgentDraft] = useState<AgentDraftForm>(EMPTY_DRAFT);

  const [duelState, setDuelState] = useState<DuelArenaState>({
    routeAId: 'gemini:gemini-3.1-flash-lite',
    routeBId: 'gemini:gemini-4-hydrogen',
    competitorA: {
      routeId: 'gemini:gemini-3.1-flash-lite',
      routeLabel: 'Gemini 3.1 Flash-Lite',
      isRunning: false,
      isComplete: false,
      ttftMs: 0,
      totalLatencyMs: 0,
      outputText: '',
      errorMessage: null,
      constitutionSha256: '',
      wasFallback: false,
    },
    competitorB: {
      routeId: 'gemini:gemini-4-hydrogen',
      routeLabel: 'Gemini 4 Hydrogen',
      isRunning: false,
      isComplete: false,
      ttftMs: 0,
      totalLatencyMs: 0,
      outputText: '',
      errorMessage: null,
      constitutionSha256: '',
      wasFallback: false,
    },
    isRunning: false,
  });

  const [probingEndpointIds, setProbingEndpointIds] = useState<Set<number>>(new Set());
  const [geminiProbeStatus, setGeminiProbeStatus] = useState<string | null>(null);
  const [geminiProbeSuccess, setGeminiProbeSuccess] = useState<boolean | null>(null);
  const [isProbingGemini, setIsProbingGemini] = useState(false);

  // Neural Foundry transient state
  const [useCognitiveArchitecture, setUseCognitiveArchitecture] = useState(true);
  const [trainingMetrics, setTrainingMetrics] = useState<FoundryTrainingMetrics>({
    status: 'IDLE',
    modelId: '',
    datasetId: '',
    currentEpoch: 0,
    currentStep: 0,
    totalSteps: 0,
    trainLoss: null,
    valLoss: null,
    perplexity: null,
    learningRate: 0,
    elapsedSeconds: 0,
    lossHistory: [],
    errorMessage: null,
  });
  const [lastEvalResult, setLastEvalResult] = useState<FoundryEvalResult | null>(null);
  const [lastInferenceOutput, setLastInferenceOutput] = useState('');
  const [foundryStatusBanner, setFoundryStatusBanner] = useState<string | null>(null);
  const [recentToolLogs, setRecentToolLogs] = useState<ToolExecutionRecord[]>([]);
  const [lastBenchmarkReport, setLastBenchmarkReport] =
    useState<EvaluationBenchmarkReport | null>(null);
  const [remoteHealth, setRemoteHealth] = useState<FoundryServiceHealth | null>(null);
  const [cloudBridgeStatus, setCloudBridgeStatus] = useState<string | null>(null);
  const [montanaCloudState, setMontanaCloudState] = useState<{
    isBusy: boolean;
    isHealthy: boolean | null;
    statusText: string | null;
  }>({ isBusy: false, isHealthy: null, statusText: null });
  const [nexusBridgeState, setNexusBridgeState] = useState<{
    isBusy: boolean;
    isHealthy: boolean | null;
    statusText: string | null;
    lastOutput: string | null;
  }>({ isBusy: false, isHealthy: null, statusText: null, lastOutput: null });

  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const chatAbortRef = useRef<AbortController | null>(null);
  const trainingStopRef = useRef(false);
  const isTrainingRef = useRef(false);
  const storeRef = useRef(store);
  storeRef.current = store;

  const [cloudApiHealth, setCloudApiHealth] = useState<FoundryServiceHealth>({
    isOnline: true,
    runtimeLabel: 'WarCore Cloud API (/api/warcore)',
    hardwareAcceleration: 'Google Cloud Run · Express + Gemini',
    cpuCount: 4,
    ramEstimateGb: 8,
    trainingRunning: false,
    deployedModel: 'warcore-local-v1',
    errorDetail: null,
  });

  const notify = useCallback((msg: string) => {
    setSnackbarMessage(msg);
  }, []);

  const refreshCloudArtifacts = useCallback(async () => {
    try {
      const data = await fetchWarCoreArtifacts();
      setStore((prev) => ({
        ...prev,
        exportedArtifacts: data.artifacts,
      }));
    } catch {
      // Keep current in-memory list if API is transiently unreachable
    }
  }, []);

  // Hydrate Cloud API health & artifacts on mount (zero local storage)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [health, artRes] = await Promise.all([
          fetchWarCoreHealth(),
          fetchWarCoreArtifacts(),
        ]);
        if (!active) return;
        setCloudApiHealth({
          isOnline: health.status === 'ok',
          runtimeLabel: `WarCore Cloud API (${health.model})`,
          hardwareAcceleration: health.geminiConfigured
            ? 'Google Cloud Run · Gemini API Activa'
            : 'Google Cloud Run · Núcleo WarCore',
          cpuCount: 4,
          ramEstimateGb: 8,
          trainingRunning: false,
          deployedModel: health.model,
          errorDetail: null,
        });
        setStore((prev) => ({
          ...prev,
          deployedCloudModelId: health.model || prev.deployedCloudModelId,
          exportedArtifacts: artRes.artifacts,
        }));
      } catch (err: unknown) {
        if (!active) return;
        setCloudApiHealth((prev) => ({
          ...prev,
          isOnline: false,
          errorDetail: err instanceof Error ? err.message : 'API Cloud sin respuesta.',
        }));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const activeAgent = useMemo(() => {
    return (
      store.agents.find((a) => a.id === store.settings.activeAgentId) ??
      store.agents[0] ??
      null
    );
  }, [store.agents, store.settings.activeAgentId]);

  const allRoutes = useMemo(() => {
    return resolveAllRoutes({
      endpoints: store.endpoints,
      customGeminiModelId: store.settings.customGeminiModelId,
      neuralFoundryUrl: store.settings.neuralFoundryUrl,
      neuralInferenceToken: store.settings.neuralInferenceToken,
      isCloudApiMode: store.settings.neuralFoundryMode === 'CLOUD_API',
      deployedCloudModelId: store.deployedCloudModelId,
    });
  }, [store.endpoints, store.settings, store.deployedCloudModelId]);

  const primaryRoute = useMemo(() => {
    return (
      findRouteById(store.settings.primaryRouteId, allRoutes) ??
      allRoutes[0]
    );
  }, [store.settings.primaryRouteId, allRoutes]);

  const fallbackRoute = useMemo(() => {
    return findRouteById(store.settings.fallbackRouteId, allRoutes);
  }, [store.settings.fallbackRouteId, allRoutes]);

  const compiledConstitution = useMemo(() => {
    return compileConstitution(store.settings.constitution, activeAgent);
  }, [store.settings.constitution, activeAgent]);

  const activeMessages = useMemo(() => {
    if (!activeAgent) return [];
    return store.messagesByAgent[activeAgent.id] ?? [];
  }, [store.messagesByAgent, activeAgent]);

  const localEngineHealth: FoundryServiceHealth = useMemo(() => {
    if (store.settings.neuralFoundryMode === 'REMOTE_PYTORCH' && remoteHealth) {
      return remoteHealth;
    }
    return {
      ...cloudApiHealth,
      trainingRunning: trainingMetrics.status === 'RUNNING',
      deployedModel: store.deployedCloudModelId ?? cloudApiHealth.deployedModel,
    };
  }, [
    store.settings.neuralFoundryMode,
    remoteHealth,
    cloudApiHealth,
    trainingMetrics.status,
    store.deployedCloudModelId,
  ]);

  const buildLocalFoundryContext = useCallback(() => {
    const s = storeRef.current;
    const depId = s.deployedCloudModelId;
    const deployedModel = depId
      ? s.foundryModels.find((m) => m.modelId === depId) ?? null
      : null;
    const tokJson = depId ? s.tokenizersByModel[depId] : undefined;
    const ckptJson = depId ? s.checkpointsByModel[depId] : undefined;

    return {
      deployedModel,
      lm: ckptJson ? LocalTransformerLM.fromCheckpoint(ckptJson).lm : null,
      tokenizer: tokJson ? LocalBpeTokenizer.fromJSON(tokJson) : null,
      useCognitiveArchitecture,
      knowledgeTriples: s.knowledgeTriples,
      memories: s.memories,
    };
  }, [useCognitiveArchitecture]);

  // --- Command Screen Actions ---
  const sendMissionCommand = useCallback(
    async (rawPrompt: string) => {
      const prompt = rawPrompt.trim();
      if (!prompt) return;
      if (chatStreamState.status === 'routing' || chatStreamState.status === 'streaming') {
        return;
      }

      const agent = activeAgent;
      const agentId = agent?.id ?? 0;
      const userMsg: MissionMessageEntity = {
        id: Date.now(),
        agentId,
        role: 'user',
        content: prompt,
        routeId: primaryRoute.routeId,
        routeLabel: primaryRoute.displayLabel,
        modelName: primaryRoute.modelName,
        providerKind: primaryRoute.kind,
        wasFallback: false,
        fallbackFrom: '',
        fallbackReason: '',
        constitutionSha256: compiledConstitution.sha256Hex,
        ttftMs: 0,
        totalLatencyMs: 0,
        isError: false,
        timestamp: Date.now(),
      };

      const historySnapshot = storeRef.current.messagesByAgent[agentId] ?? [];
      setStore((prev) => ({
        ...prev,
        messagesByAgent: {
          ...prev.messagesByAgent,
          [agentId]: [...(prev.messagesByAgent[agentId] ?? []), userMsg],
        },
      }));

      const controller = new AbortController();
      chatAbortRef.current = controller;

      let activeBanner: string | null = null;
      let wasFallback = false;

      setChatStreamState({
        status: 'routing',
        activeRouteLabel: primaryRoute.displayLabel,
        constitutionHash: compiledConstitution.shortHash,
      });

      try {
        const result = await executeRouteWithFallback({
          primaryRoute,
          fallbackRoute,
          autoFallbackEnabled: storeRef.current.settings.autoFallbackEnabled,
          constitution: storeRef.current.settings.constitution,
          agent,
          history: historySnapshot,
          userPrompt: prompt,
          localFoundry: buildLocalFoundryContext(),
          signal: controller.signal,
          onAttemptStarted: (route, fb, sha) => {
            wasFallback = fb;
            setChatStreamState({
              status: 'routing',
              activeRouteLabel: route.displayLabel,
              constitutionHash: sha.slice(0, 12),
            });
          },
          onFailover: (from, reason, to) => {
            wasFallback = true;
            activeBanner = `Fallback automático: ${from.displayLabel} falló (${reason.slice(0, 90)}) -> ${to.displayLabel}`;
          },
          onTextChunk: (accumulatedText, route, ttftMs) => {
            setChatStreamState({
              status: 'streaming',
              partialText: accumulatedText,
              activeRouteLabel: route.displayLabel,
              ttftMs,
              wasFallback,
              fallbackBanner: activeBanner,
              constitutionHash: compiledConstitution.shortHash,
            });
          },
        });

        const modelMsg: MissionMessageEntity = {
          id: Date.now() + 1,
          agentId,
          role: 'model',
          content: result.fullText,
          routeId: result.meta.routeId,
          routeLabel: result.meta.routeLabel,
          modelName: result.meta.modelName,
          providerKind: result.meta.kind,
          wasFallback: result.meta.wasFallback,
          fallbackFrom: result.meta.fallbackFromLabel ?? '',
          fallbackReason: result.meta.fallbackReason ?? '',
          constitutionSha256: result.meta.constitutionSha256,
          ttftMs: result.meta.ttftMs,
          totalLatencyMs: result.meta.totalLatencyMs,
          isError: false,
          timestamp: Date.now(),
        };

        setStore((prev) => ({
          ...prev,
          messagesByAgent: {
            ...prev.messagesByAgent,
            [agentId]: [...(prev.messagesByAgent[agentId] ?? []), modelMsg],
          },
        }));
        setChatStreamState({ status: 'idle' });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setChatStreamState({ status: 'idle' });
          notify('Generación abortada por el operador.');
          return;
        }
        const msg = err instanceof Error ? err.message : 'Error ejecutando orden.';
        const errMsg: MissionMessageEntity = {
          id: Date.now() + 1,
          agentId,
          role: 'model',
          content: msg,
          routeId: primaryRoute.routeId,
          routeLabel: primaryRoute.displayLabel,
          modelName: primaryRoute.modelName,
          providerKind: primaryRoute.kind,
          wasFallback: false,
          fallbackFrom: '',
          fallbackReason: '',
          constitutionSha256: compiledConstitution.sha256Hex,
          ttftMs: 0,
          totalLatencyMs: 0,
          isError: true,
          timestamp: Date.now(),
        };
        setStore((prev) => ({
          ...prev,
          messagesByAgent: {
            ...prev.messagesByAgent,
            [agentId]: [...(prev.messagesByAgent[agentId] ?? []), errMsg],
          },
        }));
        setChatStreamState({ status: 'error', message: msg });
      } finally {
        chatAbortRef.current = null;
      }
    },
    [
      activeAgent,
      primaryRoute,
      fallbackRoute,
      compiledConstitution,
      chatStreamState.status,
      buildLocalFoundryContext,
      notify,
    ]
  );

  const abortActiveGeneration = useCallback(() => {
    chatAbortRef.current?.abort();
    setChatStreamState({ status: 'idle' });
  }, []);

  const clearMissionThread = useCallback(() => {
    const agentId = activeAgent?.id ?? 0;
    setStore((prev) => ({
      ...prev,
      messagesByAgent: {
        ...prev.messagesByAgent,
        [agentId]: [],
      },
    }));
    setChatStreamState({ status: 'idle' });
    notify('Hilo táctico limpiado.');
  }, [activeAgent, notify]);

  // --- Route & Agent Selection ---
  const selectPrimaryRoute = useCallback((routeId: string) => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, primaryRouteId: routeId },
    }));
  }, []);

  const selectFallbackRoute = useCallback((routeId: string) => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, fallbackRouteId: routeId },
    }));
  }, []);

  const setAutoFallbackEnabled = useCallback((enabled: boolean) => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, autoFallbackEnabled: enabled },
    }));
  }, []);

  const selectAgent = useCallback((agent: AgentEntity, syncAgentRoutes = true) => {
    setStore((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        activeAgentId: agent.id,
        primaryRouteId: syncAgentRoutes
          ? agent.assignedPrimaryRouteId
          : prev.settings.primaryRouteId,
        fallbackRouteId: syncAgentRoutes
          ? agent.assignedFallbackRouteId
          : prev.settings.fallbackRouteId,
      },
    }));
  }, []);

  // --- Agents CRUD & AI Generator ---
  const updateAgentDraft = useCallback(
    (updater: (prev: AgentDraftForm) => AgentDraftForm) => {
      setAgentDraft((prev) => updater(prev));
    },
    []
  );

  const resetAgentDraft = useCallback(() => {
    setAgentDraft(EMPTY_DRAFT);
    setAgentGenState({ status: 'idle' });
  }, []);

  const generateAgentFieldsWithAi = useCallback(async () => {
    const brief = agentDraft.missionBriefInput.trim();
    if (!brief) {
      notify('Describe la misión antes de generar campos con IA.');
      return;
    }
    setAgentGenState({ status: 'generating', label: primaryRoute.displayLabel });
    try {
      const { fields, generatedBy } = await generateAgentFieldsViaRouter({
        missionBrief: brief,
        preferredRoute: primaryRoute,
        constitution: storeRef.current.settings.constitution,
      });
      setAgentDraft((prev) => ({
        ...prev,
        callsign: fields.callsign || prev.callsign,
        roleTitle: fields.roleTitle || prev.roleTitle,
        clearanceLevel: fields.clearanceLevel || prev.clearanceLevel,
        missionObjective: fields.missionObjective || prev.missionObjective,
        rulesOfEngagement: fields.rulesOfEngagement || prev.rulesOfEngagement,
        tacticalTone: fields.tacticalTone || prev.tacticalTone,
        outputProtocol: fields.outputProtocol || prev.outputProtocol,
        capabilities: fields.capabilities || prev.capabilities,
        constitutionClause: fields.constitutionClause || prev.constitutionClause,
        temperature:
          typeof fields.temperature === 'number' ? fields.temperature : prev.temperature,
        maxTokens:
          typeof fields.maxTokens === 'number' ? fields.maxTokens : prev.maxTokens,
      }));
      setAgentGenState({ status: 'success', label: generatedBy });
      notify(`Ficha táctica generada con ${generatedBy}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error generando ficha.';
      setAgentGenState({ status: 'error', message: msg });
      notify(msg);
    }
  }, [agentDraft.missionBriefInput, primaryRoute, notify]);

  const deployDraftAgent = useCallback(
    (activateImmediately: boolean) => {
      if (!agentDraft.callsign.trim() || !agentDraft.missionObjective.trim()) {
        notify('Callsign y Objetivo de Misión son obligatorios.');
        return;
      }
      const isEdit = agentDraft.editingAgentId > 0;
      const newId = isEdit ? agentDraft.editingAgentId : Date.now();
      const entity: AgentEntity = {
        id: newId,
        callsign: agentDraft.callsign.trim().toUpperCase(),
        roleTitle: agentDraft.roleTitle.trim() || 'Operador Táctico',
        clearanceLevel: agentDraft.clearanceLevel.trim() || 'OMEGA',
        missionObjective: agentDraft.missionObjective.trim(),
        rulesOfEngagement: agentDraft.rulesOfEngagement.trim(),
        tacticalTone: agentDraft.tacticalTone.trim(),
        outputProtocol: agentDraft.outputProtocol.trim(),
        capabilities: agentDraft.capabilities.trim(),
        constitutionClause: agentDraft.constitutionClause.trim(),
        temperature: agentDraft.temperature,
        maxTokens: agentDraft.maxTokens,
        assignedPrimaryRouteId: agentDraft.assignedPrimaryRouteId,
        assignedFallbackRouteId: agentDraft.assignedFallbackRouteId,
        isDeployed: true,
        createdAt: Date.now(),
      };

      setStore((prev) => {
        const exists = prev.agents.some((a) => a.id === newId);
        const agents = exists
          ? prev.agents.map((a) => (a.id === newId ? entity : a))
          : [entity, ...prev.agents];
        return {
          ...prev,
          agents,
          settings: activateImmediately
            ? {
                ...prev.settings,
                activeAgentId: newId,
                primaryRouteId: entity.assignedPrimaryRouteId,
                fallbackRouteId: entity.assignedFallbackRouteId,
              }
            : prev.settings,
        };
      });

      setAgentDraft(EMPTY_DRAFT);
      notify(
        activateImmediately
          ? `Agente ${entity.callsign} desplegado y activado en Sala de Mando.`
          : `Agente ${entity.callsign} guardado en el roster.`
      );
      if (activateImmediately) setCurrentTab('command');
    },
    [agentDraft, notify]
  );

  const loadAgentIntoEditor = useCallback((agent: AgentEntity) => {
    setAgentDraft({
      editingAgentId: agent.id,
      missionBriefInput: agent.missionObjective,
      callsign: agent.callsign,
      roleTitle: agent.roleTitle,
      clearanceLevel: agent.clearanceLevel,
      missionObjective: agent.missionObjective,
      rulesOfEngagement: agent.rulesOfEngagement,
      tacticalTone: agent.tacticalTone,
      outputProtocol: agent.outputProtocol,
      capabilities: agent.capabilities,
      constitutionClause: agent.constitutionClause,
      temperature: agent.temperature,
      maxTokens: agent.maxTokens,
      assignedPrimaryRouteId: agent.assignedPrimaryRouteId,
      assignedFallbackRouteId: agent.assignedFallbackRouteId,
    });
  }, []);

  const deleteAgent = useCallback(
    (agent: AgentEntity) => {
      if (storeRef.current.agents.length <= 1) {
        notify('Debe permanecer al menos un agente operativo en el sistema.');
        return;
      }
      setStore((prev) => {
        const remaining = prev.agents.filter((a) => a.id !== agent.id);
        const nextActiveId =
          prev.settings.activeAgentId === agent.id
            ? remaining[0].id
            : prev.settings.activeAgentId;
        return {
          ...prev,
          agents: remaining,
          settings: { ...prev.settings, activeAgentId: nextActiveId },
        };
      });
      notify(`Agente ${agent.callsign} eliminado.`);
    },
    [notify]
  );

  const buildAgentExportJson = useCallback(
    (agent: AgentEntity) => {
      const compiled = compileConstitution(storeRef.current.settings.constitution, agent);
      return JSON.stringify(
        {
          warcore_agent: agent,
          constitution_sha256: compiled.sha256Hex,
          compiled_system_prompt: compiled.fullText,
        },
        null,
        2
      );
    },
    []
  );

  const buildN8nAgentPayloadJson = useCallback((agent: AgentEntity) => {
    const compiled = compileConstitution(storeRef.current.settings.constitution, agent);
    return JSON.stringify(
      {
        event: 'warcore_agent_dispatch',
        callsign: agent.callsign,
        clearance: agent.clearanceLevel,
        primary_route: agent.assignedPrimaryRouteId,
        fallback_route: agent.assignedFallbackRouteId,
        constitution_sha256: compiled.sha256Hex,
        system_prompt: compiled.fullText,
        timestamp: new Date().toISOString(),
      },
      null,
      2
    );
  }, []);

  // --- Constitution ---
  const saveConstitution = useCallback(
    (config: ConstitutionConfig) => {
      setStore((prev) => ({
        ...prev,
        settings: { ...prev.settings, constitution: config },
      }));
      notify('Constitución Suprema guardada y propagada a todos los motores.');
    },
    [notify]
  );

  const resetConstitutionToDefault = useCallback(() => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, constitution: DEFAULT_CONSTITUTION_CONFIG },
    }));
    notify('Constitución restaurada al protocolo Cero Improvisación por defecto.');
  }, [notify]);

  // --- Duel Arena ---
  const setDuelRoutes = useCallback((routeAId: string, routeBId: string) => {
    setDuelState((prev) => ({
      ...prev,
      routeAId,
      routeBId,
      competitorA: { ...prev.competitorA, routeId: routeAId },
      competitorB: { ...prev.competitorB, routeId: routeBId },
    }));
  }, []);

  const launchModelDuel = useCallback(
    async (promptText: string) => {
      const prompt = promptText.trim();
      if (!prompt) {
        notify('Introduce una orden táctica para iniciar el duelo.');
        return;
      }
      const routeA = findRouteById(duelState.routeAId, allRoutes) ?? allRoutes[0];
      const routeB = findRouteById(duelState.routeBId, allRoutes) ?? allRoutes[1] ?? allRoutes[0];

      setDuelState((prev) => ({
        ...prev,
        isRunning: true,
        competitorA: {
          routeId: routeA.routeId,
          routeLabel: routeA.displayLabel,
          isRunning: true,
          isComplete: false,
          ttftMs: 0,
          totalLatencyMs: 0,
          outputText: '',
          errorMessage: null,
          constitutionSha256: compiledConstitution.sha256Hex,
          wasFallback: false,
        },
        competitorB: {
          routeId: routeB.routeId,
          routeLabel: routeB.displayLabel,
          isRunning: true,
          isComplete: false,
          ttftMs: 0,
          totalLatencyMs: 0,
          outputText: '',
          errorMessage: null,
          constitutionSha256: compiledConstitution.sha256Hex,
          wasFallback: false,
        },
      }));

      const runOne = async (
        side: 'competitorA' | 'competitorB',
        route: EngineRoute
      ) => {
        try {
          const res = await executeRouteWithFallback({
            primaryRoute: route,
            fallbackRoute: null,
            autoFallbackEnabled: false,
            constitution: storeRef.current.settings.constitution,
            agent: activeAgent,
            history: [],
            userPrompt: prompt,
            localFoundry: buildLocalFoundryContext(),
            onTextChunk: (acc, _r, ttftMs) => {
              setDuelState((prev) => ({
                ...prev,
                [side]: {
                  ...prev[side],
                  outputText: acc,
                  ttftMs,
                },
              }));
            },
          });
          setDuelState((prev) => ({
            ...prev,
            [side]: {
              ...prev[side],
              isRunning: false,
              isComplete: true,
              outputText: res.fullText,
              ttftMs: res.meta.ttftMs,
              totalLatencyMs: res.meta.totalLatencyMs,
              constitutionSha256: res.meta.constitutionSha256,
            },
          }));
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Error en motor.';
          setDuelState((prev) => ({
            ...prev,
            [side]: {
              ...prev[side],
              isRunning: false,
              isComplete: true,
              errorMessage: msg,
            },
          }));
        }
      };

      await Promise.all([
        runOne('competitorA', routeA),
        runOne('competitorB', routeB),
      ]);

      setDuelState((prev) => ({ ...prev, isRunning: false }));
    },
    [duelState.routeAId, duelState.routeBId, allRoutes, compiledConstitution, activeAgent, buildLocalFoundryContext, notify]
  );

  // --- Neural Foundry (WarCore Cloud API + Artifacts + Cloud Bridge) ---
  const setFoundryMode = useCallback((mode: FoundryExecutionMode) => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, neuralFoundryMode: mode },
    }));
  }, []);

  const saveFoundryConnection = useCallback(
    (
      serviceUrl: string,
      inferenceToken: string,
      adminToken: string,
      n8nWebhookUrl: string,
      n8nWebhookSecret: string
    ) => {
      setStore((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          neuralFoundryUrl: serviceUrl.trim(),
          neuralInferenceToken: inferenceToken.trim(),
          neuralAdminToken: adminToken.trim(),
          n8nWebhookUrl: n8nWebhookUrl.trim(),
          n8nWebhookSecret: n8nWebhookSecret.trim(),
        },
      }));
      notify('Configuración de conexión Neural Foundry guardada.');
    },
    [notify]
  );

  const checkFoundryHealth = useCallback(async () => {
    if (storeRef.current.settings.neuralFoundryMode === 'CLOUD_API') {
      try {
        const health = await fetchWarCoreHealth();
        setCloudApiHealth({
          isOnline: health.status === 'ok',
          runtimeLabel: `WarCore Cloud API (${health.model})`,
          hardwareAcceleration: health.geminiConfigured
            ? 'Google Cloud Run · Gemini API Activa'
            : 'Google Cloud Run · Núcleo WarCore',
          cpuCount: 4,
          ramEstimateGb: 8,
          trainingRunning: trainingMetrics.status === 'RUNNING',
          deployedModel: health.model,
          errorDetail: null,
        });
        setFoundryStatusBanner(
          `GET /api/warcore/health -> status: "${health.status}" · model: "${health.model}" · artefactos: ${health.artifactsCount ?? 0}`
        );
        await refreshCloudArtifacts();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error consultando /api/warcore/health.';
        setCloudApiHealth((prev) => ({ ...prev, isOnline: false, errorDetail: msg }));
        setFoundryStatusBanner(`WarCore Cloud API offline: ${msg}`);
      }
      return;
    }
    const url = storeRef.current.settings.neuralFoundryUrl.trim().replace(/\/+$/, '');
    if (!url) {
      setFoundryStatusBanner('Configura la URL del servicio Neural Foundry remoto primero.');
      return;
    }
    const res = await fetch(apiUrl('/api/integrations/http'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: `${url}/health`, method: 'GET' }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      status: number;
      latencyMs: number;
      text: string;
      json: Record<string, unknown> | null;
    };
    setRemoteHealth({
      isOnline: data.ok,
      runtimeLabel: data.ok
        ? `PyTorch Cloud (${String(data.json?.pytorch_version ?? 'FastAPI')})`
        : 'Servicio Remoto Desconectado',
      hardwareAcceleration: data.json?.cuda_available ? 'CUDA GPU' : 'Cloud CPU',
      cpuCount: Number(data.json?.cpu_count ?? 0),
      ramEstimateGb: Number(data.json?.ram_total_gb ?? 0),
      trainingRunning: Boolean(data.json?.training_running),
      deployedModel: (data.json?.deployed_model as string) ?? null,
      errorDetail: data.ok ? null : data.text,
    });
    setFoundryStatusBanner(
      data.ok
        ? `Foundry remoto online (HTTP ${data.status} · ${data.latencyMs} ms)`
        : `Foundry remoto offline: ${data.text}`
    );
  }, [trainingMetrics.status, refreshCloudArtifacts]);

  const loadFoundationalCorpus = useCallback(() => {
    const sha256 = sha256HexSync(FOUNDATIONAL_CORPUS_TEXT);
    const lines = FOUNDATIONAL_CORPUS_TEXT.split('\n');
    const dataset = {
      datasetId: FOUNDATIONAL_DATASET_ID,
      name: FOUNDATIONAL_DATASET_NAME,
      sourceProvenance: FOUNDATIONAL_PROVENANCE,
      licenseName: FOUNDATIONAL_LICENSE,
      cleanChars: FOUNDATIONAL_CORPUS_TEXT.length,
      lineCount: lines.length,
      sha256,
      text: FOUNDATIONAL_CORPUS_TEXT,
    };
    setStore((prev) => ({
      ...prev,
      foundryDatasets: [
        dataset,
        ...prev.foundryDatasets.filter((d) => d.datasetId !== FOUNDATIONAL_DATASET_ID),
      ],
    }));
    setFoundryStatusBanner(
      `Corpus Fundacional MIT cargado (${dataset.cleanChars} chars, ${dataset.lineCount} líneas, SHA:${sha256.slice(0, 10)}).`
    );
    notify('Corpus Fundacional WarCore ES (MIT) registrado.');
  }, [notify]);

  const registerDataset = useCallback(
    (
      datasetId: string,
      name: string,
      rawText: string,
      provenance: string,
      licenseName: string
    ) => {
      const cleanId = datasetId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const normalized = rawText
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .map((l) => l.trimEnd())
        .filter((l, idx) => l.trim().length > 0 || idx === 0)
        .join('\n')
        .trim();

      if (!cleanId) {
        notify('Dataset ID obligatorio.');
        return;
      }
      if (normalized.length < 128) {
        notify(`El corpus debe tener al menos 128 caracteres (actual: ${normalized.length}).`);
        return;
      }

      const sha256 = sha256HexSync(normalized);
      const dataset = {
        datasetId: cleanId,
        name: name.trim() || cleanId,
        sourceProvenance: provenance.trim() || 'Fuente autorizada',
        licenseName: licenseName.trim() || 'MIT',
        cleanChars: normalized.length,
        lineCount: normalized.split('\n').length,
        sha256,
        text: normalized,
      };
      setStore((prev) => ({
        ...prev,
        foundryDatasets: [
          dataset,
          ...prev.foundryDatasets.filter((d) => d.datasetId !== cleanId),
        ],
      }));
      setFoundryStatusBanner(`Dataset '${cleanId}' validado (${dataset.cleanChars} chars).`);
      notify(`Dataset '${cleanId}' registrado.`);
    },
    [notify]
  );

  const createFoundryModel = useCallback(
    (spec: NeuralArchitectureSpec) => {
      const cleanId = spec.modelId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      if (!cleanId) {
        notify('ID de modelo obligatorio.');
        return;
      }
      if (spec.dModel % spec.nHeads !== 0) {
        notify(`dModel (${spec.dModel}) debe ser divisible por nHeads (${spec.nHeads}).`);
        return;
      }
      const lm = new LocalTransformerLM(
        spec.vocabSize,
        spec.contextLength,
        spec.nLayers,
        spec.nHeads,
        spec.dModel,
        spec.dFf,
        Date.now()
      );
      const paramCount = lm.parameterCount();
      if (paramCount > 5_000_000) {
        notify(`Arquitectura excede 5M params (${paramCount.toLocaleString()}) para CPU local.`);
        return;
      }
      const ckpt = lm.toCheckpoint(0, 0);
      const info: WarCoreRuntimeStore['foundryModels'][number] = {
        modelId: cleanId,
        version: spec.version || '1.0.0',
        paramCount,
        status: 'INITIALIZED_ONLY',
        datasetId: null,
        trainedSteps: 0,
        lastTrainLoss: null,
        lastValLoss: null,
        lastPerplexity: null,
        spec: { ...spec, modelId: cleanId },
      };

      setStore((prev) => ({
        ...prev,
        foundryModels: [
          info,
          ...prev.foundryModels.filter((m) => m.modelId !== cleanId),
        ],
        checkpointsByModel: {
          ...prev.checkpointsByModel,
          [cleanId]: ckpt,
        },
      }));
      setFoundryStatusBanner(
        `Modelo '${cleanId}' inicializado (${paramCount.toLocaleString()} parámetros).`
      );
      notify(`Modelo '${cleanId}' inicializado.`);
    },
    [notify]
  );

  const trainFoundryTokenizer = useCallback(
    (modelId: string, datasetId: string, vocabSize: number) => {
      const cleanModelId = modelId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const dataset = storeRef.current.foundryDatasets.find(
        (d) => d.datasetId === datasetId
      );
      if (!dataset) {
        notify(`Dataset '${datasetId}' no encontrado. Regístralo primero.`);
        return;
      }
      const tok = LocalBpeTokenizer.trainFromCorpus(dataset.text, vocabSize);
      setStore((prev) => ({
        ...prev,
        tokenizersByModel: {
          ...prev.tokenizersByModel,
          [cleanModelId]: tok.toJSON(),
        },
      }));
      setFoundryStatusBanner(
        `Tokenizador BPE entrenado para '${cleanModelId}' (${tok.vocabSize} tokens, ${tok.merges.length} fusiones).`
      );
      notify(`BPE listo (${tok.vocabSize} tokens).`);
    },
    [notify]
  );

  const startFoundryTraining = useCallback(
    async (
      modelId: string,
      datasetId: string,
      maxSteps: number,
      batchSize: number,
      learningRate: number
    ) => {
      if (isTrainingRef.current) {
        notify('Ya hay un entrenamiento en curso.');
        return;
      }
      const cleanModelId = modelId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const modelInfo = storeRef.current.foundryModels.find(
        (m) => m.modelId === cleanModelId
      );
      const dataset = storeRef.current.foundryDatasets.find(
        (d) => d.datasetId === datasetId
      );
      const tokJson = storeRef.current.tokenizersByModel[cleanModelId];
      const ckptJson = storeRef.current.checkpointsByModel[cleanModelId];

      if (!modelInfo || !ckptJson) {
        notify(`Inicializa el modelo '${cleanModelId}' en Model Builder primero.`);
        return;
      }
      if (!dataset) {
        notify(`Registra o carga el dataset '${datasetId}' primero.`);
        return;
      }
      if (!tokJson) {
        notify(`Entrena el tokenizador BPE para '${cleanModelId}' primero.`);
        return;
      }

      isTrainingRef.current = true;
      trainingStopRef.current = false;
      const startMs = Date.now();
      const steps = Math.max(5, Math.min(2000, maxSteps));
      const bSize = Math.max(1, Math.min(16, batchSize));
      const lrBase = Math.max(1e-5, Math.min(0.1, learningRate));

      const tokenizer = LocalBpeTokenizer.fromJSON(tokJson);
      const { lm, step: startStep } = LocalTransformerLM.fromCheckpoint(ckptJson);

      const allTokens = tokenizer.encode(dataset.text, true, true);
      const splitIdx = Math.max(8, Math.floor(allTokens.length * 0.88));
      const trainTokens = allTokens.slice(0, splitIdx);
      const valTokens = allTokens.slice(splitIdx);
      const seqLen = Math.min(lm.contextLength, Math.max(8, trainTokens.length - 2));
      const valSeqLen = Math.min(lm.contextLength, Math.max(4, valTokens.length - 1));

      setTrainingMetrics({
        status: 'RUNNING',
        modelId: cleanModelId,
        datasetId,
        currentEpoch: 1,
        currentStep: 0,
        totalSteps: steps,
        trainLoss: null,
        valLoss: null,
        perplexity: null,
        learningRate: lrBase,
        elapsedSeconds: 0,
        lossHistory: [],
        errorMessage: null,
      });

      const evalEvery = Math.max(5, Math.floor(steps / 6));
      const warmup = Math.max(2, Math.floor(steps / 10));
      const history: FoundryTrainingMetrics['lossHistory'] = [];
      let lastTrainLoss = 0;
      let latestValLoss: number | null = null;
      let latestPpl: number | null = null;
      let finalStep = startStep;
      let finalEpoch = 1;

      for (let localStep = 1; localStep <= steps; localStep++) {
        if (trainingStopRef.current) break;

        const globalStep = startStep + localStep;
        finalStep = globalStep;
        finalEpoch = Math.floor((globalStep * bSize * seqLen) / Math.max(1, trainTokens.length)) + 1;

        const batchX: Int32Array[] = [];
        const batchY: Int32Array[] = [];
        const maxStart = Math.max(0, trainTokens.length - seqLen - 1);
        for (let b = 0; b < bSize; b++) {
          const s = maxStart === 0 ? 0 : Math.floor(Math.random() * (maxStart + 1));
          batchX.push(trainTokens.slice(s, s + seqLen));
          batchY.push(trainTokens.slice(s + 1, s + seqLen + 1));
        }

        const lr =
          localStep <= warmup
            ? lrBase * (localStep / warmup)
            : lrBase *
              (0.1 +
                0.9 *
                  0.5 *
                  (1 + Math.cos((Math.PI * (localStep - warmup)) / Math.max(1, steps - warmup))));

        lastTrainLoss = lm.trainBatch(batchX, batchY, lr, 1.0, 0.01);

        if (localStep === 1 || localStep % evalEvery === 0 || localStep === steps) {
          const vx = valTokens.slice(0, valSeqLen);
          const vy = valTokens.slice(1, valSeqLen + 1);
          const vLoss = lm.forwardBackwardSequence(vx, vy, 1.0, false).loss;
          latestValLoss = Number(vLoss.toFixed(4));
          latestPpl = Number(Math.exp(Math.min(20, vLoss)).toFixed(2));
        }

        if (localStep === 1 || localStep % 4 === 0 || localStep === steps) {
          history.push({
            step: localStep,
            trainLoss: Number(lastTrainLoss.toFixed(4)),
            valLoss: latestValLoss,
          });
          setTrainingMetrics({
            status: 'RUNNING',
            modelId: cleanModelId,
            datasetId,
            currentEpoch: finalEpoch,
            currentStep: localStep,
            totalSteps: steps,
            trainLoss: Number(lastTrainLoss.toFixed(4)),
            valLoss: latestValLoss,
            perplexity: latestPpl,
            learningRate: Number(lr.toFixed(6)),
            elapsedSeconds: Number(((Date.now() - startMs) / 1000).toFixed(1)),
            lossHistory: [...history],
            errorMessage: null,
          });
          // Yield to event loop so UI updates smoothly
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      const wasStopped = trainingStopRef.current;
      const finalStatus = wasStopped ? 'STOPPED' : 'COMPLETED';
      const newCkpt = lm.toCheckpoint(finalEpoch, finalStep);

      setStore((prev) => ({
        ...prev,
        foundryModels: prev.foundryModels.map((m) =>
          m.modelId === cleanModelId
            ? {
                ...m,
                status: m.status === 'DEPLOYED' ? 'DEPLOYED' : 'TRAINED',
                datasetId,
                trainedSteps: finalStep,
                lastTrainLoss: Number(lastTrainLoss.toFixed(4)),
                lastValLoss: latestValLoss,
                lastPerplexity: latestPpl,
              }
            : m
        ),
        checkpointsByModel: {
          ...prev.checkpointsByModel,
          [cleanModelId]: newCkpt,
        },
      }));

      setTrainingMetrics((prev) => ({
        ...prev,
        status: finalStatus,
        elapsedSeconds: Number(((Date.now() - startMs) / 1000).toFixed(1)),
      }));
      setFoundryStatusBanner(
        `Entrenamiento ${finalStatus} (${finalStep} steps · loss=${lastTrainLoss.toFixed(4)} · ppl=${latestPpl ?? '-'}).`
      );
      isTrainingRef.current = false;
    },
    [notify]
  );

  const stopFoundryTraining = useCallback(() => {
    trainingStopRef.current = true;
  }, []);

  const evaluateFoundryModel = useCallback(
    (modelId: string, datasetId: string, samplePrompt: string) => {
      const cleanModelId = modelId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const ckpt = storeRef.current.checkpointsByModel[cleanModelId];
      const tokJson = storeRef.current.tokenizersByModel[cleanModelId];
      const dataset = storeRef.current.foundryDatasets.find(
        (d) => d.datasetId === datasetId
      );
      if (!ckpt || !tokJson || !dataset) {
        notify('Modelo, tokenizador o dataset no encontrado.');
        return;
      }
      const { lm } = LocalTransformerLM.fromCheckpoint(ckpt);
      const tok = LocalBpeTokenizer.fromJSON(tokJson);
      const tokens = tok.encode(dataset.text, true, true);
      const valTokens = tokens.slice(Math.floor(tokens.length * 0.85));
      const seqLen = Math.min(lm.contextLength, Math.max(4, valTokens.length - 1));
      const vLoss = lm.forwardBackwardSequence(
        valTokens.slice(0, seqLen),
        valTokens.slice(1, seqLen + 1),
        1.0,
        false
      ).loss;
      const ppl = Number(Math.exp(Math.min(20, vLoss)).toFixed(2));
      const outIds = lm.generate(tok.encode(samplePrompt || 'Q: Que es WarCore AI?', true, false), {
        maxNewTokens: 48,
        temperature: 0.55,
      });
      const rawOut = tok.decode(outIds);
      const coh = evaluateAndRepairCoherence(rawOut);
      setLastEvalResult({
        valLoss: Number(vLoss.toFixed(4)),
        perplexity: ppl,
        paramCount: lm.parameterCount(),
        samplePrompt,
        sampleOutput: coh.cleanedText || '(Secuencia EOS temprana)',
        coherenceScore: coh.score,
      });
      notify(`Evaluación completada · val_loss=${vLoss.toFixed(4)} · ppl=${ppl}`);
    },
    [notify]
  );

  const deployFoundryModel = useCallback(
    async (modelId: string) => {
      const cleanModelId = modelId.trim().replace(/[^a-zA-Z0-9._-]/g, '_') || 'warcore-local-v1';
      try {
        const res = await publishWarCoreArtifact({
          modelId: cleanModelId,
          modelName: cleanModelId,
          version: '1.0.0',
          exportFormat: 'safetensors',
          quantization: 'fp16',
          activate: true,
        } as Partial<ExportedArtifactEntity> & { modelId: string; activate?: boolean });
        setStore((prev) => ({
          ...prev,
          deployedCloudModelId: cleanModelId,
          exportedArtifacts: [
            res.artifact,
            ...prev.exportedArtifacts.filter((a) => a.artifactId !== res.artifact.artifactId),
          ],
          foundryModels: prev.foundryModels.map((x) =>
            x.modelId === cleanModelId
              ? { ...x, status: 'DEPLOYED' }
              : x.status === 'DEPLOYED'
                ? { ...x, status: 'TRAINED' }
                : x
          ),
        }));
        setFoundryStatusBanner(
          `Modelo '${cleanModelId}' desplegado en POST /api/warcore/artifacts y activo en la nube.`
        );
        notify(`Modelo '${cleanModelId}' desplegado en WarCore Cloud API.`);
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Error desplegando modelo en la nube.');
      }
    },
    [notify]
  );

  const testFoundryInference = useCallback(
    async (prompt: string) => {
      const cleanPrompt = prompt.trim();
      if (!cleanPrompt) {
        notify('Escribe un prompt de prueba antes de inferir.');
        return;
      }
      try {
        const targetModel = storeRef.current.deployedCloudModelId || 'warcore-local-v1';
        const res = await inferWarCoreCloud({
          prompt: cleanPrompt,
          model: targetModel,
          systemInstruction: compiledConstitution.fullText,
          temperature: 0.25,
          maxTokens: 1024,
        });
        setLastInferenceOutput(res.output || res.text);
        setFoundryStatusBanner(
          `POST /api/warcore/infer · model=${res.model} · engine=${res.engine} · ${res.latencyMs} ms`
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error en /api/warcore/infer.';
        setLastInferenceOutput(`ERROR: ${msg}`);
        notify(msg);
      }
    },
    [compiledConstitution.fullText, notify]
  );

  const runCognitiveAudit = useCallback(() => {
    const report = runFoundryBenchmarkSuite();
    setLastBenchmarkReport(report);
    notify(`Auditoría cognitiva completada (${report.overallScorePercent}%).`);
  }, [notify]);

  const assertKnowledge = useCallback(
    (subject: string, predicate: string, value: string) => {
      if (!subject.trim() || !predicate.trim() || !value.trim()) {
        notify('Completa Sujeto, Predicado y Valor.');
        return;
      }
      const res = assertKnowledgeTriple(
        storeRef.current.knowledgeTriples,
        subject,
        predicate,
        value
      );
      setStore((prev) => ({
        ...prev,
        knowledgeTriples: res.nextTriples,
      }));
      notify(
        res.contradictions.length > 0
          ? `Contradicción detectada en ${subject}.${predicate} — degradado a INFERENCIA.`
          : `Triple verificado registrado: ${subject}.${predicate}.`
      );
    },
    [notify]
  );

  const exportFoundryArtifact = useCallback(
    async (modelId: string, format: string, quantization: string) => {
      const cleanId = modelId.trim().replace(/[^a-zA-Z0-9._-]/g, '_') || 'warcore-local-v1';
      const model = storeRef.current.foundryModels.find((m) => m.modelId === cleanId);
      const ckpt = storeRef.current.checkpointsByModel[cleanId];
      const tok = storeRef.current.tokenizersByModel[cleanId];

      const manifestObj = {
        schema: 'warcore.model_manifest.v1',
        model_id: cleanId,
        version: model?.version ?? '1.0.0',
        architecture: model?.spec ?? { modelId: cleanId, runtime: 'warcore-cloud-api' },
        export_format: format,
        quantization,
        trained_steps: model?.trainedSteps ?? 0,
        metrics: {
          train_loss: model?.lastTrainLoss ?? null,
          val_loss: model?.lastValLoss ?? null,
          perplexity: model?.lastPerplexity ?? null,
        },
        tokenizer: tok ?? null,
        exported_at: new Date().toISOString(),
      };
      const bundle = JSON.stringify({ manifest: manifestObj, checkpoint: ckpt ?? null }, null, 2);
      const sha256 = sha256HexSync(bundle);
      const sizeBytes = new TextEncoder().encode(bundle).length;

      try {
        const res = await publishWarCoreArtifact({
          artifactId: `art_${cleanId}_${Date.now()}`,
          modelId: cleanId,
          modelName: cleanId,
          version: model?.version ?? '1.0.0',
          architectureType: 'decoder_transformer',
          exportFormat: format,
          quantization,
          sha256,
          sizeBytes,
          metricsJson: JSON.stringify(manifestObj.metrics),
          manifestJson: JSON.stringify(manifestObj, null, 2),
        });

        setStore((prev) => ({
          ...prev,
          exportedArtifacts: [
            res.artifact,
            ...prev.exportedArtifacts.filter((a) => a.artifactId !== res.artifact.artifactId),
          ],
        }));

        // Also offer browser JSON download
        const blob = new Blob([bundle], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${cleanId}_${format}_${quantization}.warcore.json`;
        a.click();
        URL.revokeObjectURL(url);
        setCloudBridgeStatus(
          `Publicado en POST /api/warcore/artifacts (${res.artifact.artifactId} · total: ${res.count}).`
        );
        notify(`Artefacto ${res.artifact.artifactId} publicado en la API Cloud.`);
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Error publicando artefacto en /api/warcore/artifacts.');
      }
    },
    [notify]
  );

  // --- Arsenal: Gemini & Custom Endpoints & Cloud Integrations ---
  const updateCustomGeminiId = useCallback((modelId: string) => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, customGeminiModelId: modelId },
    }));
  }, []);

  const probeGeminiFreeTier = useCallback(async (modelId: string) => {
    setIsProbingGemini(true);
    try {
      const res = await probeGeminiModel(modelId);
      setGeminiProbeSuccess(res.success);
      setGeminiProbeStatus(`${res.message} (${res.latencyMs} ms)`);
    } finally {
      setIsProbingGemini(false);
    }
  }, []);

  const addPresetEndpoint = useCallback(
    (preset: CustomProviderPreset) => {
      const ep: CustomEndpointEntity = {
        id: Date.now(),
        presetId: preset.id,
        name: preset.label,
        baseUrl: preset.defaultBaseUrl,
        apiKey: '',
        modelName: preset.defaultModel,
        customHeadersJson: '',
        lastProbeSuccess: null,
        lastProbeStatus: '',
        lastProbeLatencyMs: 0,
        updatedAt: Date.now(),
      };
      setStore((prev) => ({
        ...prev,
        endpoints: [ep, ...prev.endpoints],
      }));
      notify(`Endpoint ${preset.label} añadido a Arsenal.`);
    },
    [notify]
  );

  const saveEndpoint = useCallback(
    (endpoint: CustomEndpointEntity) => {
      setStore((prev) => ({
        ...prev,
        endpoints: prev.endpoints.map((e) =>
          e.id === endpoint.id ? { ...endpoint, updatedAt: Date.now() } : e
        ),
      }));
      notify(`Endpoint '${endpoint.name}' guardado.`);
    },
    [notify]
  );

  const deleteEndpoint = useCallback(
    (endpoint: CustomEndpointEntity) => {
      setStore((prev) => ({
        ...prev,
        endpoints: prev.endpoints.filter((e) => e.id !== endpoint.id),
      }));
      notify(`Endpoint '${endpoint.name}' eliminado.`);
    },
    [notify]
  );

  const probeEndpoint = useCallback(async (endpoint: CustomEndpointEntity) => {
    setProbingEndpointIds((prev) => new Set(prev).add(endpoint.id));
    try {
      const res = await probeCustomEndpoint(endpoint);
      setStore((prev) => ({
        ...prev,
        endpoints: prev.endpoints.map((e) =>
          e.id === endpoint.id
            ? {
                ...e,
                lastProbeSuccess: res.success,
                lastProbeStatus: res.message,
                lastProbeLatencyMs: res.latencyMs,
              }
            : e
        ),
      }));
    } finally {
      setProbingEndpointIds((prev) => {
        const next = new Set(prev);
        next.delete(endpoint.id);
        return next;
      });
    }
  }, []);

  const saveMontanaCloudConfig = useCallback(
    (cloudUrl: string, webhookSlug: string, apiKey: string, webhookSecret: string) => {
      setStore((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          montanaCloudUrl: cloudUrl.trim(),
          montanaWebhookSlug: webhookSlug.trim(),
          montanaApiKey: apiKey.trim(),
          montanaWebhookSecret: webhookSecret.trim(),
        },
      }));
      notify('Configuración Montana Cloud guardada.');
    },
    [notify]
  );

  const probeMontanaCloudHealth = useCallback(async (cloudUrl: string, apiKey: string) => {
    const clean = cloudUrl.trim().replace(/\/+$/, '');
    if (!clean) {
      setMontanaCloudState({ isBusy: false, isHealthy: false, statusText: 'Falta URL de Montana Cloud.' });
      return;
    }
    setMontanaCloudState({ isBusy: true, isHealthy: null, statusText: 'Verificando salud...' });
    const res = await fetch(apiUrl('/api/integrations/http'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: `${clean}/health`,
        method: 'GET',
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      }),
    });
    const data = (await res.json()) as { ok: boolean; status: number; latencyMs: number; text: string };
    setMontanaCloudState({
      isBusy: false,
      isHealthy: data.ok,
      statusText: data.ok
        ? `Online (HTTP ${data.status} · ${data.latencyMs} ms)`
        : `Error HTTP ${data.status}: ${data.text.slice(0, 120)}`,
    });
  }, []);

  const sendWebhookEvent = useCallback(
    async (url: string, secret: string, sigHeader: string, payload: unknown) => {
      const res = await fetch(apiUrl('/api/integrations/webhook'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, secret, signatureHeader: sigHeader, payload }),
      });
      const data = (await res.json()) as { ok: boolean; message: string };
      notify(data.message);
      return data;
    },
    [notify]
  );

  const saveNexusBridgeConfig = useCallback(
    (nexusBaseUrl: string, nexusApiKey: string, signatureHeader: string) => {
      setStore((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          nexusBaseUrl: nexusBaseUrl.trim(),
          nexusApiKey: nexusApiKey.trim(),
          nexusSignatureHeader: signatureHeader.trim() || 'X-WarCore-Signature',
        },
      }));
      notify('Configuración Nexus Bridge guardada.');
    },
    [notify]
  );

  const probeNexusBridge = useCallback(async (baseUrl: string, apiKey: string) => {
    const clean = baseUrl.trim().replace(/\/+$/, '');
    if (!clean) {
      setNexusBridgeState({ isBusy: false, isHealthy: false, statusText: 'Falta URL Nexus.', lastOutput: null });
      return;
    }
    setNexusBridgeState((prev) => ({ ...prev, isBusy: true, statusText: 'Sondeando Nexus...' }));
    const res = await fetch(apiUrl('/api/integrations/http'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: `${clean}/health`,
        method: 'GET',
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      }),
    });
    const data = (await res.json()) as { ok: boolean; status: number; latencyMs: number; text: string };
    setNexusBridgeState({
      isBusy: false,
      isHealthy: data.ok,
      statusText: data.ok ? `Nexus Online (HTTP ${data.status} · ${data.latencyMs} ms)` : `Error (${data.status}): ${data.text.slice(0, 100)}`,
      lastOutput: data.text.slice(0, 400),
    });
  }, []);

  const deployArtifactToMcCloud = useCallback(
    async (artifact: ExportedArtifactEntity) => {
      const cleanUrl = storeRef.current.settings.montanaCloudUrl.trim().replace(/\/+$/, '');
      if (!cleanUrl) {
        notify('Configura Montana Cloud URL en Arsenal primero.');
        return;
      }
      const slug = storeRef.current.settings.montanaWebhookSlug.trim() || 'warcore-sync';
      const target = `${cleanUrl}/wh/${slug}`;
      const res = await sendWebhookEvent(
        target,
        storeRef.current.settings.montanaWebhookSecret,
        'X-WarCore-Signature',
        { event: 'deploy_artifact', artifact }
      );
      const deployment = {
        deploymentId: `dep_${Date.now()}`,
        artifactId: artifact.artifactId,
        modelId: artifact.modelId,
        version: artifact.version,
        provider: 'mccloud',
        status: res.ok ? 'DEPLOYED' : 'FAILED',
        remoteEndpointUrl: target,
        createdAt: Date.now(),
      };
      setStore((prev) => ({
        ...prev,
        cloudDeployments: [deployment, ...prev.cloudDeployments.slice(0, 19)],
      }));
      setCloudBridgeStatus(res.message);
    },
    [notify, sendWebhookEvent]
  );

  const enqueueAndFlushNexusOutbox = useCallback(
    async (eventType = 'foundry_sync') => {
      const targetUrl =
        storeRef.current.settings.n8nWebhookUrl.trim() ||
        `${storeRef.current.settings.montanaCloudUrl.trim().replace(/\/+$/, '')}/wh/${storeRef.current.settings.montanaWebhookSlug || 'warcore-sync'}`;
      const event: NexusOutboxEntity = {
        eventId: `nx_${Date.now()}`,
        eventType,
        targetUrl,
        payloadJson: JSON.stringify({
          eventType,
          constitutionSha256: compiledConstitution.sha256Hex,
          deployedCloudModelId: storeRef.current.deployedCloudModelId,
          timestamp: new Date().toISOString(),
        }),
        signatureHeader: storeRef.current.settings.nexusSignatureHeader || 'X-WarCore-Signature',
        status: 'PENDING',
        attempts: 1,
        lastError: '',
        createdAt: Date.now(),
        deliveredAt: null,
      };
      const res = await sendWebhookEvent(
        targetUrl,
        storeRef.current.settings.n8nWebhookSecret || storeRef.current.settings.montanaWebhookSecret,
        event.signatureHeader,
        JSON.parse(event.payloadJson)
      );
      const finalized: NexusOutboxEntity = {
        ...event,
        status: res.ok ? 'DELIVERED' : 'FAILED',
        lastError: res.ok ? '' : res.message,
        deliveredAt: res.ok ? Date.now() : null,
      };
      setStore((prev) => ({
        ...prev,
        nexusOutbox: [finalized, ...prev.nexusOutbox.slice(0, 19)],
      }));
      setCloudBridgeStatus(res.message);
    },
    [compiledConstitution.sha256Hex, sendWebhookEvent]
  );

  const exportSessionMarkdown = useCallback(() => {
    const lines: string[] = [
      `# WARCORE AI // REPORTE TÁCTICO DE MISIÓN`,
      `- **Agente**: ${activeAgent?.callsign ?? 'N/A'} (${activeAgent?.roleTitle ?? ''})`,
      `- **Ruta Primaria**: ${primaryRoute.displayLabel}`,
      `- **Constitución SHA-256**: \`${compiledConstitution.sha256Hex}\``,
      `- **Fecha**: ${new Date().toISOString()}`,
      '',
      '---',
      '',
    ];
    activeMessages.forEach((m) => {
      lines.push(
        `### ${m.role === 'user' ? 'OPERADOR' : m.routeLabel} (${new Date(m.timestamp).toLocaleTimeString()})`
      );
      lines.push(m.content);
      lines.push('');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `warcore_sitrep_${activeAgent?.callsign ?? 'session'}_${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Reporte SITREP Markdown descargado.');
  }, [activeAgent, primaryRoute.displayLabel, compiledConstitution.sha256Hex, activeMessages, notify]);

  const exportWorkspaceSnapshotJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(storeRef.current, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `warcore_workspace_snapshot_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Snapshot completo de WarCore AI exportado en JSON.');
  }, [notify]);

  return {
    currentTab,
    setCurrentTab,
    store,
    activeAgent,
    allRoutes,
    primaryRoute,
    fallbackRoute,
    compiledConstitution,
    activeMessages,
    chatStreamState,
    agentGenState,
    agentDraft,
    duelState,
    probingEndpointIds,
    geminiProbeStatus,
    geminiProbeSuccess,
    isProbingGemini,
    localEngineHealth,
    useCognitiveArchitecture,
    setUseCognitiveArchitecture,
    trainingMetrics,
    lastEvalResult,
    lastInferenceOutput,
    foundryStatusBanner,
    recentToolLogs,
    lastBenchmarkReport,
    cloudBridgeStatus,
    montanaCloudState,
    nexusBridgeState,
    snackbarMessage,
    consumeSnackbar: () => setSnackbarMessage(null),
    notify,
    // Actions
    sendMissionCommand,
    abortActiveGeneration,
    clearMissionThread,
    selectPrimaryRoute,
    selectFallbackRoute,
    setAutoFallbackEnabled,
    selectAgent,
    updateAgentDraft,
    resetAgentDraft,
    generateAgentFieldsWithAi,
    deployDraftAgent,
    loadAgentIntoEditor,
    deleteAgent,
    buildAgentExportJson,
    buildN8nAgentPayloadJson,
    saveConstitution,
    resetConstitutionToDefault,
    setDuelRoutes,
    launchModelDuel,
    setFoundryMode,
    saveFoundryConnection,
    checkFoundryHealth,
    loadFoundationalCorpus,
    registerDataset,
    createFoundryModel,
    trainFoundryTokenizer,
    startFoundryTraining,
    stopFoundryTraining,
    evaluateFoundryModel,
    deployFoundryModel,
    testFoundryInference,
    runCognitiveAudit,
    assertKnowledge,
    refreshCloudArtifacts,
    exportFoundryArtifact,
    deployArtifactToMcCloud,
    enqueueAndFlushNexusOutbox,
    updateCustomGeminiId,
    probeGeminiFreeTier,
    addPresetEndpoint,
    saveEndpoint,
    deleteEndpoint,
    probeEndpoint,
    saveMontanaCloudConfig,
    probeMontanaCloudHealth,
    saveNexusBridgeConfig,
    probeNexusBridge,
    sendWebhookEvent,
    exportSessionMarkdown,
    exportWorkspaceSnapshotJson,
  };
}
