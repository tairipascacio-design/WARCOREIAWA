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

export interface WarCoreRuntimeStore {
  settings: WarCoreSettings;
  agents: AgentEntity[];
  endpoints: CustomEndpointEntity[];
  messagesByAgent: Record<number, MissionMessageEntity[]>;
  foundryModels: FoundryModelInfo[];
  foundryDatasets: FoundryDatasetInfo[];
  deployedCloudModelId: string | null;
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
    neuralFoundryMode: 'CLOUD_API',
    neuralFoundryUrl: '',
    neuralInferenceToken: '',
    neuralAdminToken: '',
    n8nWebhookUrl: '',
    n8nWebhookSecret: '',
    nexusInboundSecret: '',
    nexusAllowedHosts: 'warcore-foundry,mcloud.ai.studio,n8n',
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

export function createInitialStore(): WarCoreRuntimeStore {
  return {
    settings: createDefaultSettings(),
    agents: createSeededAgents(),
    endpoints: createSeededEndpoints(),
    messagesByAgent: {},
    foundryModels: [],
    foundryDatasets: [],
    deployedCloudModelId: 'warcore-local-v1',
    tokenizersByModel: {},
    checkpointsByModel: {},
    knowledgeTriples: [
      {
        id: 'kg_seed_1',
        subject: 'WarCore AI',
        predicate: 'arquitectura',
        objectValue: 'API Full-Stack Express en Google Cloud con Constitución SHA-256',
        status: 'VERIFIED_FACT',
        source: 'Sistema Base',
        confidence: 1.0,
        timestampMs: Date.now(),
      },
      {
        id: 'kg_seed_2',
        subject: 'WarCore Cloud API',
        predicate: 'endpoints',
        objectValue: '/api/warcore/health, /api/warcore/artifacts, /api/warcore/infer',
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
