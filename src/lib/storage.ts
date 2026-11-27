import type {
  AgentEntity,
  CloudDeploymentEntity,
  CustomEndpointEntity,
  ExportedArtifactEntity,
  FoundryDatasetInfo,
  FoundryModelInfo,
  KnowledgeTriple,
  MemoryEntry,
  MissionMessageEntity,
  NexusOutboxEntity,
  WarCoreSettings,
} from '../types/warcore';
import { CUSTOM_PROVIDER_PRESETS } from '../types/warcore';
import { DEFAULT_CONSTITUTION_CONFIG } from './constitution';
import type { SerializedTokenizer } from './bpeTokenizer';
import type { SerializedTransformerCheckpoint } from './transformerLM';

const STORAGE_KEY = 'warcore_ai_web_store_v1';

export interface PersistedWarCoreData {
  settings: WarCoreSettings;
  agents: AgentEntity[];
  endpoints: CustomEndpointEntity[];
  messagesByAgent: Record<number, MissionMessageEntity[]>;
  foundryModels: FoundryModelInfo[];
  foundryDatasets: FoundryDatasetInfo[];
  deployedLocalModelId: string | null;
  tokenizersByModel: Record<string, SerializedTokenizer>;
  checkpointsByModel: Record<string, SerializedTransformerCheckpoint>;
  knowledgeTriples: KnowledgeTriple[];
  memories: MemoryEntry[];
  exportedArtifacts: ExportedArtifactEntity[];
  cloudDeployments: CloudDeploymentEntity[];
  nexusOutbox: NexusOutboxEntity[];
}

export function createDefaultSettings(): WarCoreSettings {
  return {
    constitution: DEFAULT_CONSTITUTION_CONFIG,
    primaryRouteId: 'gemini:gemini-4-hydrogen',
    fallbackRouteId: 'gemini:gemini-3.1-flash-lite',
    autoFallbackEnabled: true,
    activeAgentId: 1,
    customGeminiModelId: '',
    neuralFoundryMode: 'LOCAL_WEB',
    neuralFoundryUrl: '',
    neuralInferenceToken: '',
    neuralAdminToken: '',
    n8nWebhookUrl: '',
    n8nWebhookSecret: '',
    nexusInboundSecret: '',
    nexusAllowedHosts: 'localhost,127.0.0.1,warcore-foundry,n8n',
    warcoreApiUrl: '',
    warcoreApiKey: '',
    warcoreWebhookSecret: '',
    montanaCloudUrl: 'https://mcloud.ai.studio/api',
    montanaWebhookSlug: 'warcore-sync',
    montanaApiKey: '',
    montanaWebhookSecret: '',
    nexusBaseUrl: '',
    nexusApiKey: '',
    nexusSignatureHeader: 'X-WarCore-Signature',
  };
}

export function createSeededAgents(): AgentEntity[] {
  const now = Date.now();
  return [
    {
      id: 1,
      callsign: 'SENTINEL-01',
      roleTitle: 'Comandante Táctico General',
      clearanceLevel: 'OMEGA',
      missionObjective:
        'Ejecutar análisis operativos, arquitectura técnica y toma de decisiones bajo presión sin relleno ni improvisación.',
      rulesOfEngagement:
        '1. Verificar supuestos antes de concluir. 2. Separar hechos observados de hipótesis. 3. Proponer contramedidas concretas.',
      tacticalTone: 'Directo, militar, quirúrgico y preciso.',
      outputProtocol: 'SITREP: [DIAGNÓSTICO] -> [VECTORES] -> [ACCIÓN INMEDIATA]',
      capabilities:
        'Análisis estratégico, auditoría lógica, síntesis rápida, evaluación de riesgos.',
      constitutionClause:
        'Aplica tolerancia cero ante ambigüedades; exige parámetros verificables cuando falte contexto.',
      temperature: 0.2,
      maxTokens: 2048,
      assignedPrimaryRouteId: 'gemini:gemini-4-hydrogen',
      assignedFallbackRouteId: 'gemini:gemini-3.1-flash-lite',
      isDeployed: true,
      createdAt: now,
    },
    {
      id: 2,
      callsign: 'VIPER-AUDIT',
      roleTitle: 'Auditor de Sistemas y Ciberseguridad',
      clearanceLevel: 'BLACK-OPS',
      missionObjective:
        'Detectar vulnerabilidades, cuellos de botella, fallos de arquitectura y código frágil.',
      rulesOfEngagement:
        'No suavizar hallazgos críticos. Priorizar por severidad (CRÍTICO / ALTO / MEDIO) y entregar parche exacto.',
      tacticalTone: 'Implacable, técnico, conciso.',
      outputProtocol:
        'INFORME DE BRECHA: [SEVERIDAD] -> [CAUSA RAÍZ] -> [REMEDIACIÓN]',
      capabilities:
        'Threat modeling, revisión de código, hardening de APIs, análisis de logs.',
      constitutionClause:
        'Nunca aprobar una arquitectura si existen puntos únicos de fallo o datos sin validar.',
      temperature: 0.15,
      maxTokens: 2048,
      assignedPrimaryRouteId: 'gemini:gemini-4-hydrogen',
      assignedFallbackRouteId: 'gemini:gemini-3.1-flash-lite',
      isDeployed: true,
      createdAt: now + 1,
    },
  ];
}

export function createSeededEndpoints(): CustomEndpointEntity[] {
  const now = Date.now();
  const presetIds = [
    'deepseek',
    'groq',
    'openrouter',
    'openai',
    'xai',
    'ollama',
    'nexus',
    'n8n',
  ];
  return presetIds.map((pid, idx) => {
    const preset = CUSTOM_PROVIDER_PRESETS.find((p) => p.id === pid)!;
    return {
      id: idx + 1,
      presetId: preset.id,
      name: preset.label,
      baseUrl: preset.defaultBaseUrl,
      apiKey: '',
      modelName: preset.defaultModel,
      customHeadersJson: '',
      lastProbeSuccess: null,
      lastProbeStatus: '',
      lastProbeLatencyMs: 0,
      updatedAt: now,
    };
  });
}

export function createInitialStore(): PersistedWarCoreData {
  return {
    settings: createDefaultSettings(),
    agents: createSeededAgents(),
    endpoints: createSeededEndpoints(),
    messagesByAgent: {},
    foundryModels: [],
    foundryDatasets: [],
    deployedLocalModelId: null,
    tokenizersByModel: {},
    checkpointsByModel: {},
    knowledgeTriples: [
      {
        id: 'kg_seed_1',
        subject: 'WarCore AI',
        predicate: 'arquitectura',
        objectValue: 'Enrutamiento multi-modelo con Constitución unificada SHA-256',
        status: 'VERIFIED_FACT',
        source: 'Sistema Base',
        confidence: 1.0,
        timestampMs: Date.now(),
      },
      {
        id: 'kg_seed_2',
        subject: 'Motor Local Foundry',
        predicate: 'optimizador',
        objectValue: 'Decoder-Only Transformer + BPE Byte-Level + AdamW',
        status: 'VERIFIED_FACT',
        source: 'Sistema Base',
        confidence: 1.0,
        timestampMs: Date.now(),
      },
    ],
    memories: [],
    exportedArtifacts: [],
    cloudDeployments: [],
    nexusOutbox: [],
  };
}

export function loadPersistedStore(): PersistedWarCoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialStore();
    const parsed = JSON.parse(raw) as Partial<PersistedWarCoreData>;
    const defaults = createInitialStore();
    return {
      ...defaults,
      ...parsed,
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
        constitution: {
          ...defaults.settings.constitution,
          ...(parsed.settings?.constitution || {}),
        },
      },
      agents: parsed.agents && parsed.agents.length > 0 ? parsed.agents : defaults.agents,
      endpoints:
        parsed.endpoints && parsed.endpoints.length > 0
          ? parsed.endpoints
          : defaults.endpoints,
    };
  } catch {
    return createInitialStore();
  }
}

export function savePersistedStore(data: PersistedWarCoreData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Handle localStorage quota gracefully by trimming large checkpoints if needed
    try {
      const compact: PersistedWarCoreData = {
        ...data,
        checkpointsByModel: {},
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore
    }
  }
}
