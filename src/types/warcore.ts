export type WarCoreTab =
  | 'command'
  | 'agents'
  | 'constitution'
  | 'foundry'
  | 'duel'
  | 'arsenal';

export type ProviderKind = 'GEMINI_AI_LOGIC' | 'CUSTOM_AI' | 'WARCORE_NEURAL_CORE';

export interface GeminiPreset {
  modelId: string;
  displayName: string;
  tierBadge: string;
  description: string;
}

export const GEMINI_PRESETS: GeminiPreset[] = [
  {
    modelId: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    tierBadge: 'GRATIS / DEFAULT',
    description:
      'Modelo rápido oficial de Gemini 4 para razonamiento táctico, síntesis y JSON estricto.',
  },
  {
    modelId: 'gemini-3.1-flash-lite',
    displayName: 'Gemini 3.1 Flash-Lite',
    tierBadge: 'GRATIS / ULTRA-RÁPIDO',
    description:
      'Modelo ligero de mínima latencia para respuestas inmediatas y fallback de alta disponibilidad.',
  },
  {
    modelId: 'gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    tierBadge: 'PRO / RAZONAMIENTO AVANZADO',
    description:
      'Modelo de alta capacidad para arquitectura compleja, auditoría profunda y lógica STEM.',
  },
  {
    modelId: 'gemini-4-argon',
    displayName: 'Gemini 4 Argon',
    tierBadge: 'CLOUD / MÁXIMO PODER',
    description:
      'Modelo insignia para análisis adversarial, código crítico y planificación estratégica.',
  },
];

export interface CustomProviderPreset {
  id: string;
  label: string;
  defaultBaseUrl: string;
  defaultModel: string;
  requiresApiKey: boolean;
  hint: string;
}

export const CUSTOM_PROVIDER_PRESETS: CustomProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    requiresApiKey: true,
    hint: 'deepseek-chat / deepseek-reasoner',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    requiresApiKey: true,
    hint: 'gpt-4.1-mini / gpt-4o-mini / o3-mini',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    requiresApiKey: true,
    hint: 'Soporta modelos :free (Llama 3.3, DeepSeek R1)',
  },
  {
    id: 'groq',
    label: 'Groq',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    requiresApiKey: true,
    hint: 'Free Tier de ultra baja latencia (LPU)',
  },
  {
    id: 'xai',
    label: 'xAI (Grok)',
    defaultBaseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    requiresApiKey: true,
    hint: 'grok-3-mini / grok-2-latest',
  },
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    requiresApiKey: false,
    hint: 'Localhost (http://localhost:11434/v1) o IP LAN',
  },
  {
    id: 'nexus',
    label: 'Nexus Sync (Cloud)',
    defaultBaseUrl: 'https://nexus-api.example.com/v1',
    defaultModel: 'nexus-core',
    requiresApiKey: true,
    hint: 'Sincronización Nexus (/v1/chat/completions)',
  },
  {
    id: 'n8n',
    label: 'Montana Cloud Webhook',
    defaultBaseUrl: 'https://mcloud.ai.studio/api/wh/warcore-sync',
    defaultModel: 'cloud-agent',
    requiresApiKey: false,
    hint: 'Webhook unificado en Montana Cloud (/api/wh/warcore-sync)',
  },
  {
    id: 'montana_cloud',
    label: 'Montana Cloud',
    defaultBaseUrl: 'https://mcloud.ai.studio/api',
    defaultModel: 'montana-infra',
    requiresApiKey: false,
    hint: 'Montana Cloud (/api/health, /api/kv, /api/wh)',
  },
  {
    id: 'custom',
    label: 'Custom Endpoint',
    defaultBaseUrl: 'https://api.example.com/v1',
    defaultModel: 'custom-model',
    requiresApiKey: true,
    hint: 'Cualquier API OpenAI-compatible (/chat/completions)',
  },
];

export type EngineRoute =
  | {
      kind: 'GEMINI_AI_LOGIC';
      routeId: string;
      displayLabel: string;
      modelName: string;
    }
  | {
      kind: 'CUSTOM_AI';
      routeId: string;
      displayLabel: string;
      modelName: string;
      endpointId: number;
      presetId: string;
      endpointName: string;
      baseUrl: string;
      apiKey: string;
      customHeadersJson: string;
    }
  | {
      kind: 'WARCORE_NEURAL_CORE';
      routeId: string;
      displayLabel: string;
      modelName: string;
      baseUrl: string;
      inferenceToken: string;
      isLocalMode: boolean;
      deployedLocalModelId: string | null;
    };

export interface CustomEndpointEntity {
  id: number;
  presetId: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  modelName: string;
  customHeadersJson: string;
  lastProbeSuccess: boolean | null;
  lastProbeStatus: string;
  lastProbeLatencyMs: number;
  updatedAt: number;
}

export interface AgentEntity {
  id: number;
  callsign: string;
  roleTitle: string;
  clearanceLevel: string;
  missionObjective: string;
  rulesOfEngagement: string;
  tacticalTone: string;
  outputProtocol: string;
  capabilities: string;
  constitutionClause: string;
  temperature: number;
  maxTokens: number;
  assignedPrimaryRouteId: string;
  assignedFallbackRouteId: string;
  isDeployed: boolean;
  createdAt: number;
}

export interface MissionMessageEntity {
  id: number;
  agentId: number;
  role: 'user' | 'model' | 'system_event';
  content: string;
  routeId: string;
  routeLabel: string;
  modelName: string;
  providerKind: string;
  wasFallback: boolean;
  fallbackFrom: string;
  fallbackReason: string;
  constitutionSha256: string;
  ttftMs: number;
  totalLatencyMs: number;
  isError: boolean;
  timestamp: number;
}

export interface ConstitutionConfig {
  supremacyTitle: string;
  supremeMandate: string;
  prohibitedBehaviors: string;
  outputDiscipline: string;
  strictLockEnabled: boolean;
}

export interface CompiledConstitution {
  fullText: string;
  sha256Hex: string;
  shortHash: string;
  byteLength: number;
}

export interface WarCoreSettings {
  constitution: ConstitutionConfig;
  primaryRouteId: string;
  fallbackRouteId: string;
  autoFallbackEnabled: boolean;
  activeAgentId: number;
  customGeminiModelId: string;
  neuralFoundryMode: 'LOCAL_WEB' | 'REMOTE_PYTORCH';
  neuralFoundryUrl: string;
  neuralInferenceToken: string;
  neuralAdminToken: string;
  n8nWebhookUrl: string;
  n8nWebhookSecret: string;
  nexusInboundSecret: string;
  nexusAllowedHosts: string;
  warcoreApiUrl: string;
  warcoreApiKey: string;
  warcoreWebhookSecret: string;
  montanaCloudUrl: string;
  montanaWebhookSlug: string;
  montanaApiKey: string;
  montanaWebhookSecret: string;
  nexusBaseUrl: string;
  nexusApiKey: string;
  nexusSignatureHeader: string;
}

export interface GeneratedAgentFields {
  callsign: string;
  roleTitle: string;
  clearanceLevel: string;
  missionObjective: string;
  rulesOfEngagement: string;
  tacticalTone: string;
  outputProtocol: string;
  capabilities: string;
  constitutionClause: string;
  temperature: number;
  maxTokens: number;
}

export interface AgentDraftForm {
  editingAgentId: number;
  missionBriefInput: string;
  callsign: string;
  roleTitle: string;
  clearanceLevel: string;
  missionObjective: string;
  rulesOfEngagement: string;
  tacticalTone: string;
  outputProtocol: string;
  capabilities: string;
  constitutionClause: string;
  temperature: number;
  maxTokens: number;
  assignedPrimaryRouteId: string;
  assignedFallbackRouteId: string;
}

export interface TacticalArchetype {
  id: string;
  title: string;
  briefPrompt: string;
}

export const TACTICAL_ARCHETYPES: TacticalArchetype[] = [
  {
    id: 'cyber_osint',
    title: 'Analista OSINT / Ciberseguridad',
    briefPrompt:
      'Agente táctico de ciberdefensa, análisis de vectores de ataque, auditoría de superficie expuesta y respuesta a incidentes.',
  },
  {
    id: 'systems_architect',
    title: 'Auditor de Sistemas Críticos',
    briefPrompt:
      'Ingeniero principal implacable de sistemas distribuidos, concurrencia, arquitectura limpia, detección de cuellos de botella y cero tolerancia a código simulado.',
  },
  {
    id: 'war_strategist',
    title: 'Estratega de Operaciones',
    briefPrompt:
      'Comandante de planificación táctica, análisis de escenarios adversariales, árboles de decisión y planes de contingencia.',
  },
  {
    id: 'data_extractor',
    title: 'Extractor de Inteligencia JSON',
    briefPrompt:
      'Operador de inteligencia estructurada que convierte reportes caóticos en matrices accionables, entidades verificables y riesgos priorizados.',
  },
];

export interface ProbeResult {
  success: boolean;
  httpStatus: number | null;
  latencyMs: number;
  message: string;
  discoveredModelsCount?: number;
}

export interface RouteExecutionMeta {
  routeId: string;
  routeLabel: string;
  modelName: string;
  kind: ProviderKind;
  wasFallback: boolean;
  fallbackFromLabel?: string;
  fallbackReason?: string;
  constitutionSha256: string;
  ttftMs: number;
  totalLatencyMs: number;
}

export type ChatStreamState =
  | { status: 'idle' }
  | { status: 'routing'; activeRouteLabel: string; constitutionHash: string }
  | {
      status: 'streaming';
      partialText: string;
      activeRouteLabel: string;
      ttftMs: number;
      wasFallback: boolean;
      fallbackBanner: string | null;
      constitutionHash: string;
    }
  | { status: 'error'; message: string };

export interface DuelCompetitorState {
  routeId: string;
  routeLabel: string;
  isRunning: boolean;
  isComplete: boolean;
  ttftMs: number;
  totalLatencyMs: number;
  outputText: string;
  errorMessage: string | null;
  constitutionSha256: string;
  wasFallback: boolean;
}

export interface DuelArenaState {
  routeAId: string;
  routeBId: string;
  competitorA: DuelCompetitorState;
  competitorB: DuelCompetitorState;
  isRunning: boolean;
}

// Neural Foundry & Cognitive Architecture Models
export type FoundryExecutionMode = 'LOCAL_WEB' | 'REMOTE_PYTORCH';

export interface NeuralArchitectureSpec {
  modelId: string;
  version: string;
  profileKey: string;
  vocabSize: number;
  contextLength: number;
  nLayers: number;
  nHeads: number;
  dModel: number;
  dFf: number;
  dropout: number;
  tieWeights: boolean;
}

export interface FoundryServiceHealth {
  isOnline: boolean;
  runtimeLabel: string;
  hardwareAcceleration: string;
  cpuCount: number;
  ramEstimateGb: number;
  trainingRunning: boolean;
  deployedModel: string | null;
  errorDetail: string | null;
}

export interface FoundryDatasetInfo {
  datasetId: string;
  name: string;
  sourceProvenance: string;
  licenseName: string;
  cleanChars: number;
  lineCount: number;
  sha256: string;
  text: string;
}

export interface FoundryModelInfo {
  modelId: string;
  version: string;
  paramCount: number;
  status: 'INITIALIZED_ONLY' | 'TRAINING' | 'TRAINED' | 'DEPLOYED' | 'STOPPED' | 'FAILED';
  datasetId: string | null;
  trainedSteps: number;
  lastTrainLoss: number | null;
  lastValLoss: number | null;
  lastPerplexity: number | null;
  spec: NeuralArchitectureSpec;
}

export interface TrainingLossPoint {
  step: number;
  trainLoss: number;
  valLoss: number | null;
}

export interface FoundryTrainingMetrics {
  status: 'IDLE' | 'PREPARING' | 'RUNNING' | 'COMPLETED' | 'STOPPED' | 'FAILED';
  modelId: string;
  datasetId: string;
  currentEpoch: number;
  currentStep: number;
  totalSteps: number;
  trainLoss: number | null;
  valLoss: number | null;
  perplexity: number | null;
  learningRate: number;
  elapsedSeconds: number;
  lossHistory: TrainingLossPoint[];
  errorMessage: string | null;
}

export interface FoundryEvalResult {
  valLoss: number;
  perplexity: number;
  paramCount: number;
  samplePrompt: string;
  sampleOutput: string;
  coherenceScore: number;
}

export type EpistemicStatus = 'VERIFIED_FACT' | 'INFERENCE' | 'UNKNOWN';

export interface KnowledgeTriple {
  id: string;
  subject: string;
  predicate: string;
  objectValue: string;
  status: EpistemicStatus;
  source: string;
  confidence: number;
  timestampMs: number;
}

export interface ContradictionAlert {
  subject: string;
  predicate: string;
  existingValue: string;
  conflictingValue: string;
  existingSource: string;
  newSource: string;
}

export interface MemoryEntry {
  id: string;
  content: string;
  kind: 'FACT' | 'HYPOTHESIS' | 'UNKNOWN' | 'EPISODE';
  confidence: number;
  privacyScope: 'SESSION_ONLY' | 'PERSISTENT' | 'REDACTED';
  createdAtMs: number;
  ttlMs: number;
  tags: string[];
}

export interface ToolExecutionRecord {
  toolName: string;
  argumentsSummary: string;
  authorized: boolean;
  executed: boolean;
  verifiedOk: boolean;
  outputSummary: string;
  timestampMs: number;
}

export interface BenchmarkDimensionScore {
  id: string;
  name: string;
  passed: boolean;
  score: number;
  detail: string;
}

export interface EvaluationBenchmarkReport {
  timestampMs: number;
  beforeBaselineTrainLoss: number;
  beforeBaselineValLoss: number;
  beforeBaselinePerplexity: number;
  beforeBaselineCoherence: number;
  afterTrainLoss: number;
  afterValLoss: number;
  afterPerplexity: number;
  afterCoherence: number;
  maxNumericalGradRelError: number;
  checkpointRestoredExact: boolean;
  overallScorePercent: number;
  dimensions: BenchmarkDimensionScore[];
  trainedWeightsSummary: string;
}

export interface ExportedArtifactEntity {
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

export interface CloudDeploymentEntity {
  deploymentId: string;
  artifactId: string;
  modelId: string;
  version: string;
  provider: string;
  status: string;
  remoteEndpointUrl: string;
  createdAt: number;
}

export interface NexusOutboxEntity {
  eventId: string;
  eventType: string;
  targetUrl: string;
  payloadJson: string;
  signatureHeader: string;
  status: 'PENDING' | 'DELIVERED' | 'FAILED';
  attempts: number;
  lastError: string;
  createdAt: number;
  deliveredAt: number | null;
}
