import React, { useMemo, useState } from 'react';
import {
  Activity,
  Brain,
  Cpu,
  Database,
  Download,
  FlaskConical,
  Play,
  RefreshCw,
  Rocket,
  Send,
  Square,
  Upload,
} from 'lucide-react';
import type {
  CloudDeploymentEntity,
  EvaluationBenchmarkReport,
  ExportedArtifactEntity,
  FoundryDatasetInfo,
  FoundryEvalResult,
  FoundryExecutionMode,
  FoundryModelInfo,
  FoundryServiceHealth,
  FoundryTrainingMetrics,
  KnowledgeTriple,
  MemoryEntry,
  NeuralArchitectureSpec,
  NexusOutboxEntity,
  ToolExecutionRecord,
} from '../types/warcore';
import { LocalBpeTokenizer, type SerializedTokenizer } from '../lib/bpeTokenizer';
import { TacticalPanel } from '../components/TacticalUI';

interface NeuralFoundryScreenProps {
  mode: FoundryExecutionMode;
  health: FoundryServiceHealth;
  models: FoundryModelInfo[];
  datasets: FoundryDatasetInfo[];
  deployedLocalModelId: string | null;
  tokenizersByModel: Record<string, SerializedTokenizer>;
  trainingMetrics: FoundryTrainingMetrics;
  lastEvalResult: FoundryEvalResult | null;
  lastInferenceOutput: string;
  statusBanner: string | null;
  useCognitiveArchitecture: boolean;
  knowledgeTriples: KnowledgeTriple[];
  memories: MemoryEntry[];
  recentToolLogs: ToolExecutionRecord[];
  lastBenchmarkReport: EvaluationBenchmarkReport | null;
  exportedArtifacts: ExportedArtifactEntity[];
  cloudDeployments: CloudDeploymentEntity[];
  nexusOutbox: NexusOutboxEntity[];
  cloudBridgeStatus: string | null;
  serviceUrl: string;
  inferenceToken: string;
  adminToken: string;
  n8nWebhookUrl: string;
  n8nWebhookSecret: string;
  onSelectMode: (mode: FoundryExecutionMode) => void;
  onSaveConnection: (
    serviceUrl: string,
    inferenceToken: string,
    adminToken: string,
    n8nWebhookUrl: string,
    n8nWebhookSecret: string
  ) => void;
  onCheckHealth: () => void;
  onLoadFoundationalCorpus: () => void;
  onRegisterDataset: (
    datasetId: string,
    name: string,
    rawText: string,
    provenance: string,
    licenseName: string
  ) => void;
  onCreateModel: (spec: NeuralArchitectureSpec) => void;
  onTrainTokenizer: (modelId: string, datasetId: string, vocabSize: number) => void;
  onStartTraining: (
    modelId: string,
    datasetId: string,
    maxSteps: number,
    batchSize: number,
    learningRate: number
  ) => void;
  onStopTraining: () => void;
  onEvaluateModel: (modelId: string, datasetId: string, samplePrompt: string) => void;
  onDeployModel: (modelId: string) => void;
  onTestInference: (prompt: string) => void;
  onToggleCognitiveMode: (enabled: boolean) => void;
  onRunCognitiveAudit: () => void;
  onAssertKnowledge: (subject: string, predicate: string, value: string) => void;
  onPruneMemory: (clearAll: boolean) => void;
  onExportArtifact: (modelId: string, format: string, quantization: string) => void;
  onDeployToMcCloud: (artifact: ExportedArtifactEntity) => void;
  onFlushNexusOutbox: () => void;
}

function estimateSpecParams(spec: NeuralArchitectureSpec): number {
  const tokEmb = spec.vocabSize * spec.dModel;
  const posEmb = spec.contextLength * spec.dModel;
  const attn = 4 * spec.dModel * spec.dModel + 4 * spec.dModel;
  const ffn = 2 * spec.dModel * spec.dFf + spec.dModel + spec.dFf;
  const ln = 4 * spec.dModel;
  const blocks = spec.nLayers * (attn + ffn + ln);
  const finalLn = 2 * spec.dModel;
  return tokEmb + posEmb + blocks + finalLn;
}

export function NeuralFoundryScreen(props: NeuralFoundryScreenProps) {
  const [modelId, setModelId] = useState('warcore-local-v1');
  const [vocabSize, setVocabSize] = useState(512);
  const [contextLength, setContextLength] = useState(64);
  const [nLayers, setNLayers] = useState(2);
  const [nHeads, setNHeads] = useState(2);
  const [dModel, setDModel] = useState(64);
  const [dFf, setDFf] = useState(128);

  const [datasetId, setDatasetId] = useState('warcore_es_fundacional_v1');
  const [datasetName, setDatasetName] = useState('Corpus Operativo WarCore');
  const [provenance, setProvenance] = useState('Corpus técnico propio autorizado');
  const [licenseName, setLicenseName] = useState('MIT');
  const [rawCorpus, setRawCorpus] = useState('');
  const [bpeTestInput, setBpeTestInput] = useState('SITUACION: Perimetro activo sin anomalias.');

  const [maxSteps, setMaxSteps] = useState(120);
  const [batchSize, setBatchSize] = useState(4);
  const [learningRate, setLearningRate] = useState(0.005);
  const [authorizedTrain, setAuthorizedTrain] = useState(true);

  const [testPrompt, setTestPrompt] = useState('Q: Que es WarCore AI?');
  const [kgSubject, setKgSubject] = useState('Motor Local Web');
  const [kgPredicate, setKgPredicate] = useState('estado');
  const [kgValue, setKgValue] = useState('Operativo con Transformer Float32');

  const [exportFormat, setExportFormat] = useState('onnx');
  const [quantization, setQuantization] = useState('int8');

  const [remoteUrl, setRemoteUrl] = useState(props.serviceUrl);
  const [remoteToken, setRemoteToken] = useState(props.inferenceToken);
  const [remoteAdmin, setRemoteAdmin] = useState(props.adminToken);
  const [webhookUrl, setWebhookUrl] = useState(props.n8nWebhookUrl);
  const [webhookSecret, setWebhookSecret] = useState(props.n8nWebhookSecret);

  const spec: NeuralArchitectureSpec = {
    modelId,
    version: '1.0.0',
    profileKey: 'micro_web',
    vocabSize,
    contextLength,
    nLayers,
    nHeads,
    dModel,
    dFf,
    dropout: 0.1,
    tieWeights: true,
  };
  const estParams = estimateSpecParams(spec);

  const bpePreview = useMemo(() => {
    const tokData = props.tokenizersByModel[modelId];
    if (!tokData) return null;
    const tok = LocalBpeTokenizer.fromJSON(tokData);
    const ids = Array.from(tok.encode(bpeTestInput, false, false));
    return {
      vocabSize: tok.vocabSize,
      merges: tok.merges.length,
      ids: ids.slice(0, 24),
      totalTokens: ids.length,
    };
  }, [props.tokenizersByModel, modelId, bpeTestInput]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawCorpus(text.slice(0, 500_000));
    setProvenance(`Archivo local importado (${file.name})`);
  };

  const applyPreset = (preset: 'nano' | 'micro' | 'tactical') => {
    if (preset === 'nano') {
      setVocabSize(384);
      setContextLength(48);
      setNLayers(1);
      setNHeads(2);
      setDModel(32);
      setDFf(64);
    } else if (preset === 'micro') {
      setVocabSize(512);
      setContextLength(64);
      setNLayers(2);
      setNHeads(2);
      setDModel(64);
      setDFf(128);
    } else {
      setVocabSize(768);
      setContextLength(96);
      setNLayers(2);
      setNHeads(4);
      setDModel(96);
      setDFf(256);
    }
  };

  // Loss curve SVG points
  const lossPoints = props.trainingMetrics.lossHistory;
  const svgChart = useMemo(() => {
    if (lossPoints.length < 2) return null;
    const w = 520;
    const h = 110;
    const losses = lossPoints.map((p) => p.trainLoss);
    const minL = Math.min(...losses) * 0.95;
    const maxL = Math.max(...losses, minL + 0.1);
    const pts = lossPoints
      .map((p, idx) => {
        const x = (idx / (lossPoints.length - 1)) * w;
        const y = h - ((p.trainLoss - minL) / (maxL - minL)) * (h - 16) - 8;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return { w, h, pts, minL, maxL };
  }, [lossPoints]);

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold tracking-wide text-[#FFB300]">
              NEURAL FOUNDRY // MOTOR PROPIO Y COGNICIÓN
            </h1>
            <p className="text-sm text-[#93A5B8]">
              Entrena un Transformer Decoder-Only con tokenizador BPE y AdamW en el navegador, o conecta tu servicio PyTorch remoto.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[#2D3846] bg-[#12171D] p-1">
            <button
              type="button"
              onClick={() => props.onSelectMode('LOCAL_WEB')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                props.mode === 'LOCAL_WEB'
                  ? 'bg-[#FFB300] text-[#0A0E11]'
                  : 'text-[#93A5B8] hover:text-[#EAF0F6]'
              }`}
            >
              Local Web Engine
            </button>
            <button
              type="button"
              onClick={() => props.onSelectMode('REMOTE_PYTORCH')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                props.mode === 'REMOTE_PYTORCH'
                  ? 'bg-[#00E5FF] text-[#0A0E11]'
                  : 'text-[#93A5B8] hover:text-[#EAF0F6]'
              }`}
            >
              PyTorch Remoto
            </button>
          </div>
        </div>

        {props.statusBanner && (
          <div className="rounded-md border border-[#00E5FF]/50 bg-[#003B45]/40 px-4 py-2.5 text-xs font-mono-tabular text-[#00E5FF]">
            {props.statusBanner}
          </div>
        )}

        {/* Engine Health & Remote Connection */}
        <TacticalPanel accent={props.health.isOnline ? 'emerald' : 'crimson'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#00E676]" />
                <h2 className="font-display text-sm font-bold text-[#EAF0F6]">
                  Estado del Motor de Cómputo
                </h2>
              </div>
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-[#93A5B8] font-mono-tabular">
                <span>Runtime: {props.health.runtimeLabel}</span>
                <span aria-hidden="true">·</span>
                <span>CPU Threads: {props.health.cpuCount}</span>
                <span aria-hidden="true">·</span>
                <span>RAM Est: {props.health.ramEstimateGb} GB</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#FFB300]">
                  Desplegado: {props.deployedLocalModelId ?? 'Ninguno'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={props.onCheckHealth}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3846] px-3 py-1.5 text-xs font-medium text-[#EAF0F6] hover:bg-[#222B36] whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Verificar Salud
            </button>
          </div>

          {props.mode === 'REMOTE_PYTORCH' && (
            <div className="mt-4 grid gap-3 border-t border-[#2D3846] pt-4 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="url"
                value={remoteUrl}
                onChange={(e) => setRemoteUrl(e.target.value)}
                placeholder="URL Servicio Neural Foundry (https://...)"
                className="rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-xs text-[#EAF0F6]"
              />
              <input
                type="password"
                value={remoteToken}
                onChange={(e) => setRemoteToken(e.target.value)}
                placeholder="Inference Token"
                className="rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-xs text-[#EAF0F6]"
              />
              <input
                type="password"
                value={remoteAdmin}
                onChange={(e) => setRemoteAdmin(e.target.value)}
                placeholder="Admin Token"
                className="rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-xs text-[#EAF0F6]"
              />
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="Webhook n8n / McCloud URL"
                className="rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-xs text-[#EAF0F6]"
              />
              <input
                type="password"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder="Webhook Secret"
                className="rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-xs text-[#EAF0F6]"
              />
              <button
                type="button"
                onClick={() =>
                  props.onSaveConnection(
                    remoteUrl,
                    remoteToken,
                    remoteAdmin,
                    webhookUrl,
                    webhookSecret
                  )
                }
                className="rounded-md bg-[#00E5FF] px-3 py-2 text-xs font-semibold text-[#0A0E11] hover:bg-[#00E5FF]/90 whitespace-nowrap"
              >
                Guardar Conexión Remota
              </button>
            </div>
          )}
        </TacticalPanel>

        {/* 1. Model Builder & 2. Corpus + BPE */}
        <div className="grid gap-6 lg:grid-cols-2">
          <TacticalPanel>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#FFB300]">
                01. Constructor de Arquitectura Transformer
              </h2>
              <span className="text-xs font-mono-tabular text-[#00E5FF]">
                {estParams.toLocaleString()} params
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyPreset('nano')}
                className="rounded border border-[#2D3846] bg-[#12171D] px-2.5 py-1 text-xs text-[#EAF0F6] hover:border-[#FFB300]"
              >
                Nano (384v · 1L)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('micro')}
                className="rounded border border-[#2D3846] bg-[#12171D] px-2.5 py-1 text-xs text-[#EAF0F6] hover:border-[#FFB300]"
              >
                Micro Web (512v · 2L)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('tactical')}
                className="rounded border border-[#2D3846] bg-[#12171D] px-2.5 py-1 text-xs text-[#EAF0F6] hover:border-[#FFB300]"
              >
                Táctico (768v · 2L)
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-3">
                <label className="text-xs text-[#93A5B8]">Model ID</label>
                <input
                  type="text"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
                />
              </div>
              <div>
                <label className="text-xs text-[#93A5B8]">Vocab Size</label>
                <input
                  type="number"
                  value={vocabSize}
                  onChange={(e) => setVocabSize(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
                />
              </div>
              <div>
                <label className="text-xs text-[#93A5B8]">Contexto</label>
                <input
                  type="number"
                  value={contextLength}
                  onChange={(e) => setContextLength(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
                />
              </div>
              <div>
                <label className="text-xs text-[#93A5B8]">Capas (L)</label>
                <input
                  type="number"
                  value={nLayers}
                  onChange={(e) => setNLayers(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
                />
              </div>
              <div>
                <label className="text-xs text-[#93A5B8]">Cabezas (H)</label>
                <input
                  type="number"
                  value={nHeads}
                  onChange={(e) => setNHeads(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
                />
              </div>
              <div>
                <label className="text-xs text-[#93A5B8]">d_model</label>
                <input
                  type="number"
                  value={dModel}
                  onChange={(e) => setDModel(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
                />
              </div>
              <div>
                <label className="text-xs text-[#93A5B8]">d_ff</label>
                <input
                  type="number"
                  value={dFf}
                  onChange={(e) => setDFf(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => props.onCreateModel(spec)}
              className="mt-4 w-full rounded-md bg-[#FFB300] px-4 py-2 text-xs font-semibold text-[#0A0E11] hover:bg-[#FFD54F] transition-colors"
            >
              Inicializar Pesos Aleatorios
            </button>

            {props.models.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-[#2D3846] pt-3">
                <div className="text-xs font-medium text-[#93A5B8]">
                  Modelos Registrados ({props.models.length})
                </div>
                {props.models.map((m) => (
                  <div
                    key={m.modelId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#2D3846] bg-[#12171D] px-3 py-2 text-xs font-mono-tabular"
                  >
                    <div>
                      <span className="font-semibold text-[#EAF0F6]">{m.modelId}</span>
                      <span className="ml-2 text-[#93A5B8]">
                        {m.status} · {m.trainedSteps} steps · ppl {m.lastPerplexity ?? '-'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModelId(m.modelId)}
                      className="text-[#00E5FF] hover:underline"
                    >
                      Seleccionar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </TacticalPanel>

          {/* 02. Corpus & BPE Tokenizer */}
          <TacticalPanel>
            <h2 className="font-display text-base font-bold text-[#00E5FF]">
              02. Corpus Curado y Tokenizador BPE
            </h2>
            <p className="mt-1 text-xs text-[#93A5B8]">
              Carga el Corpus Fundacional MIT de WarCore o importa tu propio archivo de texto limpio.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  props.onLoadFoundationalCorpus();
                  setDatasetId('warcore_es_fundacional_v1');
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#0A0E11] hover:bg-[#00E5FF]/90 whitespace-nowrap"
              >
                <Database className="h-3.5 w-3.5" />
                Cargar Corpus Fundacional MIT
              </button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#2D3846] bg-[#12171D] px-3 py-1.5 text-xs font-medium text-[#EAF0F6] hover:border-[#00E5FF] whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                Subir .TXT / .MD
                <input
                  type="file"
                  accept=".txt,.md,.csv,.jsonl"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={datasetId}
                onChange={(e) => setDatasetId(e.target.value)}
                placeholder="Dataset ID"
                className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
              />
              <input
                type="text"
                value={licenseName}
                onChange={(e) => setLicenseName(e.target.value)}
                placeholder="Licencia (ej. MIT)"
                className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
              />
              <input
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                placeholder="Nombre del dataset"
                className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
              />
              <input
                type="text"
                value={provenance}
                onChange={(e) => setProvenance(e.target.value)}
                placeholder="Procedencia verificable"
                className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
              />
            </div>

            <textarea
              rows={3}
              value={rawCorpus}
              onChange={(e) => setRawCorpus(e.target.value)}
              placeholder="O pega aquí texto limpio (>=128 caracteres) para entrenar tu propio dataset..."
              className="mt-2.5 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-xs text-[#EAF0F6] placeholder-[#5D6F82]"
            />

            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  props.onRegisterDataset(
                    datasetId,
                    datasetName,
                    rawCorpus,
                    provenance,
                    licenseName
                  )
                }
                className="rounded-md border border-[#2D3846] bg-[#222B36] px-3 py-1.5 text-xs font-medium text-[#EAF0F6] hover:bg-[#2D3846]"
              >
                Validar y Registrar Corpus
              </button>
              <button
                type="button"
                onClick={() => props.onTrainTokenizer(modelId, datasetId, vocabSize)}
                className="rounded-md bg-[#FFB300] px-3 py-1.5 text-xs font-semibold text-[#0A0E11] hover:bg-[#FFD54F]"
              >
                Entrenar BPE ({vocabSize} vocab)
              </button>
            </div>

            {props.datasets.length > 0 && (
              <div className="mt-3 text-xs font-mono-tabular text-[#93A5B8]">
                Datasets activos:{' '}
                {props.datasets
                  .map((d) => `${d.datasetId} (${d.cleanChars} chars)`)
                  .join(' · ')}
              </div>
            )}

            {bpePreview && (
              <div className="mt-3 rounded border border-[#2D3846] bg-[#12171D] p-3">
                <div className="flex items-center justify-between text-xs font-mono-tabular text-[#00E676]">
                  <span>BPE activo ({modelId})</span>
                  <span>
                    {bpePreview.vocabSize} tokens · {bpePreview.merges} fusiones
                  </span>
                </div>
                <input
                  type="text"
                  value={bpeTestInput}
                  onChange={(e) => setBpeTestInput(e.target.value)}
                  className="mt-2 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1 text-xs text-[#EAF0F6]"
                />
                <div className="mt-1.5 text-xs font-mono-tabular text-[#93A5B8]">
                  IDs ({bpePreview.totalTokens} tokens): [{bpePreview.ids.join(', ')}
                  {bpePreview.totalTokens > 24 ? ', ...' : ''}]
                </div>
              </div>
            )}
          </TacticalPanel>
        </div>

        {/* 03. Training Loop & Loss Curve */}
        <TacticalPanel accent="amber">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#FFB300]">
                03. Entrenamiento Real (Backprop Analítico + AdamW)
              </h2>
              <p className="text-xs text-[#93A5B8]">
                Ejecuta pasos reales de entrenamiento autoregresivo con warmup, cosine decay y validación estratificada.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#EAF0F6]">
              <input
                type="checkbox"
                checked={authorizedTrain}
                onChange={(e) => setAuthorizedTrain(e.target.checked)}
                className="accent-[#FFB300]"
              />
              Autorización explícita de cómputo
            </label>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div>
              <label className="text-xs text-[#93A5B8]">Max Steps</label>
              <input
                type="number"
                value={maxSteps}
                onChange={(e) => setMaxSteps(Number(e.target.value))}
                className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
              />
            </div>
            <div>
              <label className="text-xs text-[#93A5B8]">Batch Size</label>
              <input
                type="number"
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
              />
            </div>
            <div>
              <label className="text-xs text-[#93A5B8]">Learning Rate</label>
              <input
                type="number"
                step="0.001"
                value={learningRate}
                onChange={(e) => setLearningRate(Number(e.target.value))}
                className="mt-1 w-full rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
              />
            </div>
            <div className="flex items-end gap-2">
              {props.trainingMetrics.status === 'RUNNING' ? (
                <button
                  type="button"
                  onClick={props.onStopTraining}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#FF3D3D] px-3 py-2 text-xs font-semibold text-white whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5" />
                  Detener
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!authorizedTrain}
                  onClick={() =>
                    props.onStartTraining(
                      modelId,
                      datasetId,
                      maxSteps,
                      batchSize,
                      learningRate
                    )
                  }
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#FFB300] px-3 py-2 text-xs font-semibold text-[#0A0E11] hover:bg-[#FFD54F] disabled:opacity-40 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  Iniciar Entrenamiento
                </button>
              )}
            </div>
          </div>

          {/* Metrics & Loss Curve */}
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="space-y-2 rounded border border-[#2D3846] bg-[#12171D] p-3 text-xs font-mono-tabular">
              <div className="flex justify-between">
                <span className="text-[#93A5B8]">Estado</span>
                <span className="text-[#FFB300]">{props.trainingMetrics.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#93A5B8]">Progreso</span>
                <span>
                  {props.trainingMetrics.currentStep} / {props.trainingMetrics.totalSteps}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#93A5B8]">Train Loss</span>
                <span className="text-[#00E5FF]">
                  {props.trainingMetrics.trainLoss ?? '-'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#93A5B8]">Val Loss</span>
                <span className="text-[#00E676]">
                  {props.trainingMetrics.valLoss ?? '-'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#93A5B8]">Perplejidad</span>
                <span>{props.trainingMetrics.perplexity ?? '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#93A5B8]">Tiempo</span>
                <span>{props.trainingMetrics.elapsedSeconds} s</span>
              </div>
            </div>

            <div className="md:col-span-2 rounded border border-[#2D3846] bg-[#12171D] p-3">
              <div className="mb-1 flex items-center justify-between text-xs text-[#93A5B8]">
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-[#FFB300]" />
                  Curva de Pérdida (Train Loss)
                </span>
                {svgChart && (
                  <span className="font-mono-tabular">
                    min {svgChart.minL.toFixed(3)} · max {svgChart.maxL.toFixed(3)}
                  </span>
                )}
              </div>
              {svgChart ? (
                <svg
                  viewBox={`0 0 ${svgChart.w} ${svgChart.h}`}
                  className="h-28 w-full overflow-visible"
                >
                  <polyline
                    fill="none"
                    stroke="#FFB300"
                    strokeWidth="2.2"
                    points={svgChart.pts}
                  />
                </svg>
              ) : (
                <div className="flex h-28 items-center justify-center text-xs text-[#5D6F82]">
                  Ejecuta pasos de entrenamiento para visualizar la convergencia en tiempo real.
                </div>
              )}
            </div>
          </div>
        </TacticalPanel>

        {/* 04. Evaluation, Cognitive Audit & Deployment */}
        <div className="grid gap-6 lg:grid-cols-2">
          <TacticalPanel>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#00E676]">
                04. Evaluación, Despliegue e Inferencia
              </h2>
              <label className="inline-flex items-center gap-2 text-xs text-[#EAF0F6]">
                <input
                  type="checkbox"
                  checked={props.useCognitiveArchitecture}
                  onChange={(e) => props.onToggleCognitiveMode(e.target.checked)}
                  className="accent-[#00E676]"
                />
                Pipeline Cognitivo (Fases 2-6)
              </label>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => props.onEvaluateModel(modelId, datasetId, testPrompt)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3846] bg-[#222B36] px-3 py-1.5 text-xs font-medium text-[#EAF0F6] hover:bg-[#2D3846]"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Evaluar Checkpoint
              </button>
              <button
                type="button"
                onClick={() => props.onDeployModel(modelId)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#00E676] px-3 py-1.5 text-xs font-semibold text-[#0A0E11] hover:bg-[#00E676]/90"
              >
                <Rocket className="h-3.5 w-3.5" />
                Desplegar en WARCORE-NEURAL-CORE
              </button>
              <button
                type="button"
                onClick={props.onRunCognitiveAudit}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#00E5FF]/50 px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#003B45]/40"
              >
                <Brain className="h-3.5 w-3.5" />
                Benchmark Gradientes & BPE
              </button>
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder="Prompt de prueba para inferencia local..."
                className="min-w-0 flex-1 rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs text-[#EAF0F6]"
              />
              <button
                type="button"
                onClick={() => props.onTestInference(testPrompt)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#FFB300] px-3 py-1.5 text-xs font-semibold text-[#0A0E11] whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                Probar
              </button>
            </div>

            {props.lastEvalResult && (
              <div className="mt-3 rounded border border-[#2D3846] bg-[#12171D] p-3 text-xs font-mono-tabular">
                <div className="text-[#00E676]">
                  Val Loss: {props.lastEvalResult.valLoss} · Perplejidad:{' '}
                  {props.lastEvalResult.perplexity} · Coherencia:{' '}
                  {props.lastEvalResult.coherenceScore}
                </div>
                <div className="mt-1 text-[#93A5B8]">
                  Muestra: {props.lastEvalResult.sampleOutput}
                </div>
              </div>
            )}

            {props.lastInferenceOutput && (
              <pre className="mt-3 max-h-48 overflow-auto rounded border border-[#2D3846] bg-[#0A0E11] p-3 text-xs text-[#EAF0F6] whitespace-pre-wrap font-mono-tabular">
                {props.lastInferenceOutput}
              </pre>
            )}

            {props.lastBenchmarkReport && (
              <div className="mt-3 rounded border border-[#00E5FF]/40 bg-[#12171D] p-3 text-xs">
                <div className="flex justify-between font-mono-tabular font-semibold text-[#00E5FF]">
                  <span>Benchmark Suite: {props.lastBenchmarkReport.overallScorePercent}%</span>
                  <span>Grad Err: {props.lastBenchmarkReport.maxNumericalGradRelError}</span>
                </div>
                <div className="mt-2 space-y-1">
                  {props.lastBenchmarkReport.dimensions.map((d) => (
                    <div key={d.id} className="flex justify-between gap-2 text-[#93A5B8]">
                      <span>{d.name}</span>
                      <span className={d.passed ? 'text-[#00E676]' : 'text-[#FF3D3D]'}>
                        {d.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </TacticalPanel>

          {/* 05. Knowledge Core & Memory Engine + 06. Cloud Bridge */}
          <div className="space-y-6">
            <TacticalPanel>
              <h2 className="font-display text-base font-bold text-[#EAF0F6]">
                05. KnowledgeCore y Memoria Cognitiva
              </h2>
              <div className="mt-2 flex flex-wrap gap-3 text-xs font-mono-tabular text-[#93A5B8]">
                <span>Triples verificados: {props.knowledgeTriples.length}</span>
                <span aria-hidden="true">·</span>
                <span>Episodios en memoria: {props.memories.length}</span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={kgSubject}
                  onChange={(e) => setKgSubject(e.target.value)}
                  placeholder="Sujeto"
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                />
                <input
                  type="text"
                  value={kgPredicate}
                  onChange={(e) => setKgPredicate(e.target.value)}
                  placeholder="Predicado"
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                />
                <input
                  type="text"
                  value={kgValue}
                  onChange={(e) => setKgValue(e.target.value)}
                  placeholder="Valor"
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                />
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => props.onAssertKnowledge(kgSubject, kgPredicate, kgValue)}
                  className="rounded bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#0A0E11]"
                >
                  Asertar Hecho
                </button>
                <button
                  type="button"
                  onClick={() => props.onPruneMemory(false)}
                  className="rounded border border-[#2D3846] px-3 py-1.5 text-xs text-[#93A5B8] hover:text-[#EAF0F6]"
                >
                  Purgar Expirados
                </button>
                <button
                  type="button"
                  onClick={() => props.onPruneMemory(true)}
                  className="rounded border border-[#FF3D3D]/50 px-3 py-1.5 text-xs text-[#FF3D3D]"
                >
                  Limpiar Memoria
                </button>
              </div>
            </TacticalPanel>

            <TacticalPanel accent="cyan">
              <h2 className="font-display text-base font-bold text-[#00E5FF]">
                06. Exportación de Artefactos y Puente Cloud
              </h2>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value)}
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                >
                  <option value="onnx">ONNX Manifest (IR v8)</option>
                  <option value="gguf">GGUF Manifest (v3)</option>
                  <option value="safetensors">WarCore Weights JSON</option>
                </select>
                <select
                  value={quantization}
                  onChange={(e) => setQuantization(e.target.value)}
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                >
                  <option value="int8">INT8</option>
                  <option value="fp16">FP16</option>
                  <option value="fp32">FP32</option>
                </select>
                <button
                  type="button"
                  onClick={() => props.onExportArtifact(modelId, exportFormat, quantization)}
                  className="inline-flex items-center gap-1.5 rounded bg-[#FFB300] px-3 py-1.5 text-xs font-semibold text-[#0A0E11]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar Artefacto
                </button>
                <button
                  type="button"
                  onClick={props.onFlushNexusOutbox}
                  className="rounded border border-[#00E5FF]/60 px-3 py-1.5 text-xs text-[#00E5FF]"
                >
                  Sincronizar Outbox Nexus
                </button>
              </div>

              {props.cloudBridgeStatus && (
                <div className="mt-2 text-xs font-mono-tabular text-[#00E676]">
                  {props.cloudBridgeStatus}
                </div>
              )}

              {props.exportedArtifacts.length > 0 && (
                <div className="mt-3 space-y-2">
                  {props.exportedArtifacts.slice(0, 3).map((art) => (
                    <div
                      key={art.artifactId}
                      className="flex items-center justify-between gap-2 rounded border border-[#2D3846] bg-[#12171D] px-3 py-2 text-xs font-mono-tabular"
                    >
                      <span className="truncate text-[#EAF0F6]">
                        {art.modelId} ({art.exportFormat}/{art.quantization}) ·{' '}
                        {(art.sizeBytes / 1024).toFixed(1)} KB
                      </span>
                      <button
                        type="button"
                        onClick={() => props.onDeployToMcCloud(art)}
                        className="shrink-0 text-[#00E5FF] hover:underline"
                      >
                        Enviar a McCloud
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </TacticalPanel>
          </div>
        </div>
      </div>
    </div>
  );
}
