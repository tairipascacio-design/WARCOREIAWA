import type { ExportedArtifactEntity } from '../types/warcore';

function getConfiguredApiBaseUrl(): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return (metaEnv?.VITE_API_BASE_URL ?? '').trim();
  } catch {
    return '';
  }
}

/**
 * Resolves an API path to either a relative URL (web deployment)
 * or an absolute URL when VITE_API_BASE_URL is configured (native APK / Capacitor).
 */
export function resolveApiUrl(path: string, baseOverride?: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const rawBase = (baseOverride !== undefined ? baseOverride : getConfiguredApiBaseUrl()).trim();
  if (!rawBase) {
    return normalizedPath;
  }
  const cleanBase = rawBase.replace(/\/+$/, '');
  return `${cleanBase}${normalizedPath}`;
}

export function apiUrl(path: string): string {
  return resolveApiUrl(path);
}

export interface WarCoreCloudHealthResponse {
  status: string;
  model: string;
  service?: string;
  artifactsCount?: number;
  geminiConfigured?: boolean;
  timestamp?: number;
}

export interface WarCoreArtifactsListResponse {
  status: string;
  count: number;
  artifacts: ExportedArtifactEntity[];
}

export interface WarCoreArtifactPublishResponse {
  status: string;
  artifact: ExportedArtifactEntity;
  count: number;
}

export interface WarCoreInferResponse {
  status: string;
  model: string;
  engine: string;
  output: string;
  text: string;
  latencyMs: number;
  constitutionSha256: string;
}

export async function fetchWarCoreHealth(): Promise<WarCoreCloudHealthResponse> {
  const res = await fetch(apiUrl('/api/warcore/health'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} al consultar /api/warcore/health`);
  }
  return (await res.json()) as WarCoreCloudHealthResponse;
}

export async function fetchWarCoreArtifacts(): Promise<WarCoreArtifactsListResponse> {
  const res = await fetch(apiUrl('/api/warcore/artifacts'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} al consultar /api/warcore/artifacts`);
  }
  return (await res.json()) as WarCoreArtifactsListResponse;
}

export async function publishWarCoreArtifact(
  artifact: Partial<ExportedArtifactEntity> & { modelId: string }
): Promise<WarCoreArtifactPublishResponse> {
  const res = await fetch(apiUrl('/api/warcore/artifacts'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(artifact),
  });
  const data = (await res.json().catch(() => ({}))) as WarCoreArtifactPublishResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status} al publicar artefacto en la nube`);
  }
  return data;
}

export async function inferWarCoreCloud(payload: {
  prompt: string;
  model?: string;
  systemInstruction?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<WarCoreInferResponse> {
  const { signal, ...body } = payload;
  const res = await fetch(apiUrl('/api/warcore/infer'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as WarCoreInferResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status} en /api/warcore/infer`);
  }
  return data;
}
