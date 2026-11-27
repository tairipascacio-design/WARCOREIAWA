import React, { useState } from 'react';
import {
  Activity,
  Cloud,
  Download,
  Plus,
  Save,
  Send,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  CustomEndpointEntity,
  CustomProviderPreset,
  EngineRoute,
  WarCoreSettings,
} from '../types/warcore';
import { CUSTOM_PROVIDER_PRESETS, GEMINI_PRESETS } from '../types/warcore';
import { RouteSelectorModal, TacticalPanel } from '../components/TacticalUI';

interface ArsenalScreenProps {
  settings: WarCoreSettings;
  endpoints: CustomEndpointEntity[];
  allRoutes: EngineRoute[];
  primaryRoute: EngineRoute;
  fallbackRoute: EngineRoute | null;
  probingEndpointIds: Set<number>;
  geminiProbeStatus: string | null;
  geminiProbeSuccess: boolean | null;
  isProbingGemini: boolean;
  montanaCloudState: {
    isBusy: boolean;
    isHealthy: boolean | null;
    statusText: string | null;
  };
  nexusBridgeState: {
    isBusy: boolean;
    isHealthy: boolean | null;
    statusText: string | null;
    lastOutput: string | null;
  };
  onSelectPrimaryRoute: (routeId: string) => void;
  onSelectFallbackRoute: (routeId: string) => void;
  onToggleAutoFallback: (enabled: boolean) => void;
  onUpdateCustomGeminiId: (modelId: string) => void;
  onProbeGemini: (modelId: string) => void;
  onAddPresetEndpoint: (preset: CustomProviderPreset) => void;
  onSaveEndpoint: (ep: CustomEndpointEntity) => void;
  onDeleteEndpoint: (ep: CustomEndpointEntity) => void;
  onProbeEndpoint: (ep: CustomEndpointEntity) => void;
  onSaveMontanaCloudConfig: (
    cloudUrl: string,
    webhookSlug: string,
    apiKey: string,
    webhookSecret: string
  ) => void;
  onProbeMontanaCloudHealth: (cloudUrl: string, apiKey: string) => void;
  onSaveNexusBridgeConfig: (
    baseUrl: string,
    apiKey: string,
    signatureHeader: string
  ) => void;
  onProbeNexusBridge: (baseUrl: string, apiKey: string) => void;
  onSendTestWebhook: (
    url: string,
    secret: string,
    sigHeader: string,
    payload: unknown
  ) => void;
  onExportWorkspaceSnapshot: () => void;
}

export function ArsenalScreen(props: ArsenalScreenProps) {
  const [pickingPrimary, setPickingPrimary] = useState(false);
  const [pickingFallback, setPickingFallback] = useState(false);
  const [customGemini, setCustomGemini] = useState(props.settings.customGeminiModelId);

  const [mcUrl, setMcUrl] = useState(props.settings.montanaCloudUrl);
  const [mcSlug, setMcSlug] = useState(props.settings.montanaWebhookSlug);
  const [mcKey, setMcKey] = useState(props.settings.montanaApiKey);
  const [mcSecret, setMcSecret] = useState(props.settings.montanaWebhookSecret);

  const [nxUrl, setNxUrl] = useState(props.settings.nexusBaseUrl);
  const [nxKey, setNxKey] = useState(props.settings.nexusApiKey);
  const [nxHeader, setNxHeader] = useState(props.settings.nexusSignatureHeader);

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold tracking-wide text-[#FFB300]">
              ARSENAL DE MODELOS, ENDPOINTS Y CLOUD BRIDGE
            </h1>
            <p className="text-sm text-[#93A5B8]">
              Configura la ruta primaria, fallback automático, endpoints OpenAI-compatibles y puentes Montana Cloud / Nexus.
            </p>
          </div>
          <button
            type="button"
            onClick={props.onExportWorkspaceSnapshot}
            className="inline-flex items-center gap-2 rounded-md border border-[#FFB300]/60 bg-[#FFB300]/10 px-3.5 py-2 text-xs font-semibold text-[#FFB300] hover:bg-[#FFB300]/20 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Exportar Workspace JSON
          </button>
        </div>

        {/* Routing & Auto-Fallback */}
        <TacticalPanel accent="amber">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#FFB300]">
              Enrutamiento Multi-Modelo y Fallback Automático
            </h2>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#EAF0F6]">
              <input
                type="checkbox"
                checked={props.settings.autoFallbackEnabled}
                onChange={(e) => props.onToggleAutoFallback(e.target.checked)}
                className="h-4 w-4 accent-[#00E676]"
              />
              Fallback Automático Activado
            </label>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setPickingPrimary(true)}
              className="rounded-md border border-[#2D3846] bg-[#12171D] px-4 py-3 text-left hover:border-[#FFB300]/60"
            >
              <div className="text-xs text-[#93A5B8]">Motor Primario Activo</div>
              <div className="mt-0.5 truncate text-sm font-semibold text-[#FFB300]">
                {props.primaryRoute.displayLabel}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPickingFallback(true)}
              className="rounded-md border border-[#2D3846] bg-[#12171D] px-4 py-3 text-left hover:border-[#00E5FF]/60"
            >
              <div className="text-xs text-[#93A5B8]">Motor Fallback de Respaldo</div>
              <div className="mt-0.5 truncate text-sm font-semibold text-[#00E5FF]">
                {props.fallbackRoute?.displayLabel ?? 'Gemini 3.1 Flash-Lite'}
              </div>
            </button>
          </div>
        </TacticalPanel>

        {/* Gemini Server-Side Models */}
        <TacticalPanel accent="cyan">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#00E5FF]">
              Motores Gemini (SDK @google/genai en Servidor)
            </h2>
            {props.geminiProbeStatus && (
              <span
                className={`text-xs font-mono-tabular ${
                  props.geminiProbeSuccess ? 'text-[#00E676]' : 'text-[#FF3D3D]'
                }`}
              >
                {props.geminiProbeStatus}
              </span>
            )}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {GEMINI_PRESETS.map((gp) => (
              <div
                key={gp.modelId}
                className="flex flex-col justify-between rounded-md border border-[#2D3846] bg-[#12171D] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#EAF0F6]">
                      {gp.displayName}
                    </span>
                    <span className="text-[11px] font-mono-tabular text-[#00E5FF]">
                      {gp.tierBadge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#93A5B8]">{gp.description}</p>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => props.onSelectPrimaryRoute(`gemini:${gp.modelId}`)}
                    className="rounded bg-[#FFB300] px-2.5 py-1 text-xs font-semibold text-[#0A0E11]"
                  >
                    Usar Primario
                  </button>
                  <button
                    type="button"
                    disabled={props.isProbingGemini}
                    onClick={() => props.onProbeGemini(gp.modelId)}
                    className="inline-flex items-center gap-1 rounded border border-[#2D3846] px-2.5 py-1 text-xs text-[#EAF0F6] hover:bg-[#222B36]"
                  >
                    <Activity className="h-3 w-3" />
                    Probar
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#2D3846] pt-3">
            <input
              type="text"
              value={customGemini}
              onChange={(e) => setCustomGemini(e.target.value)}
              placeholder="ID Gemini personalizado (ej. gemini-4-carbon)"
              className="min-w-0 flex-1 rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
            />
            <button
              type="button"
              onClick={() => props.onUpdateCustomGeminiId(customGemini)}
              className="rounded bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#0A0E11] whitespace-nowrap"
            >
              Añadir ID Gemini
            </button>
          </div>
        </TacticalPanel>

        {/* Custom OpenAI-Compatible Endpoints */}
        <TacticalPanel>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#EAF0F6]">
              Endpoints Custom AI (OpenAI-Compatible)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_PROVIDER_PRESETS.slice(0, 6).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => props.onAddPresetEndpoint(preset)}
                  className="inline-flex items-center gap-1 rounded border border-[#2D3846] bg-[#12171D] px-2.5 py-1 text-xs text-[#EAF0F6] hover:border-[#FFB300]"
                >
                  <Plus className="h-3 w-3" />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {props.endpoints.map((ep) => (
              <EndpointEditorRow
                key={ep.id}
                endpoint={ep}
                isProbing={props.probingEndpointIds.has(ep.id)}
                onSave={props.onSaveEndpoint}
                onDelete={props.onDeleteEndpoint}
                onProbe={props.onProbeEndpoint}
                onSelectPrimary={() => props.onSelectPrimaryRoute(`custom:${ep.id}`)}
              />
            ))}
          </div>
        </TacticalPanel>

        {/* Montana Cloud & Nexus Bridge */}
        <div className="grid gap-6 lg:grid-cols-2">
          <TacticalPanel>
            <div className="flex items-center gap-2 text-[#FFB300]">
              <Cloud className="h-4 w-4" />
              <h2 className="font-display text-base font-bold">Montana Cloud Bridge</h2>
            </div>
            <div className="mt-3 space-y-2.5">
              <input
                type="url"
                value={mcUrl}
                onChange={(e) => setMcUrl(e.target.value)}
                placeholder="Montana Cloud API URL (https://mcloud.ai.studio/api)"
                className="w-full rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs text-[#EAF0F6]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={mcSlug}
                  onChange={(e) => setMcSlug(e.target.value)}
                  placeholder="Webhook Slug"
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs text-[#EAF0F6]"
                />
                <input
                  type="password"
                  value={mcKey}
                  onChange={(e) => setMcKey(e.target.value)}
                  placeholder="API Key (opcional)"
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs text-[#EAF0F6]"
                />
              </div>
              <input
                type="password"
                value={mcSecret}
                onChange={(e) => setMcSecret(e.target.value)}
                placeholder="Webhook HMAC Secret"
                className="w-full rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs text-[#EAF0F6]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    props.onSaveMontanaCloudConfig(mcUrl, mcSlug, mcKey, mcSecret)
                  }
                  className="rounded bg-[#FFB300] px-3 py-1.5 text-xs font-semibold text-[#0A0E11]"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  disabled={props.montanaCloudState.isBusy}
                  onClick={() => props.onProbeMontanaCloudHealth(mcUrl, mcKey)}
                  className="rounded border border-[#2D3846] px-3 py-1.5 text-xs text-[#EAF0F6]"
                >
                  Probar Health
                </button>
                <button
                  type="button"
                  onClick={() =>
                    props.onSendTestWebhook(
                      `${mcUrl.replace(/\/+$/, '')}/wh/${mcSlug || 'warcore-sync'}`,
                      mcSecret,
                      'X-WarCore-Signature',
                      { event: 'warcore_ping', source: 'web_arsenal' }
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#00E5FF]/50 px-3 py-1.5 text-xs text-[#00E5FF]"
                >
                  <Send className="h-3 w-3" />
                  Test Webhook
                </button>
              </div>
              {props.montanaCloudState.statusText && (
                <div className="text-xs font-mono-tabular text-[#93A5B8]">
                  {props.montanaCloudState.statusText}
                </div>
              )}
            </div>
          </TacticalPanel>

          <TacticalPanel>
            <div className="flex items-center gap-2 text-[#00E5FF]">
              <Zap className="h-4 w-4" />
              <h2 className="font-display text-base font-bold">Nexus Sync Bridge</h2>
            </div>
            <div className="mt-3 space-y-2.5">
              <input
                type="url"
                value={nxUrl}
                onChange={(e) => setNxUrl(e.target.value)}
                placeholder="Nexus Base URL (https://...)"
                className="w-full rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs text-[#EAF0F6]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  value={nxKey}
                  onChange={(e) => setNxKey(e.target.value)}
                  placeholder="Nexus API Key"
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs text-[#EAF0F6]"
                />
                <input
                  type="text"
                  value={nxHeader}
                  onChange={(e) => setNxHeader(e.target.value)}
                  placeholder="Signature Header"
                  className="rounded border border-[#2D3846] bg-[#0A0E11] px-3 py-1.5 text-xs text-[#EAF0F6]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => props.onSaveNexusBridgeConfig(nxUrl, nxKey, nxHeader)}
                  className="rounded bg-[#00E5FF] px-3 py-1.5 text-xs font-semibold text-[#0A0E11]"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  disabled={props.nexusBridgeState.isBusy}
                  onClick={() => props.onProbeNexusBridge(nxUrl, nxKey)}
                  className="rounded border border-[#2D3846] px-3 py-1.5 text-xs text-[#EAF0F6]"
                >
                  Sondear Nexus
                </button>
              </div>
              {props.nexusBridgeState.statusText && (
                <div className="text-xs font-mono-tabular text-[#93A5B8]">
                  {props.nexusBridgeState.statusText}
                </div>
              )}
            </div>
          </TacticalPanel>
        </div>
      </div>

      <RouteSelectorModal
        open={pickingPrimary}
        title="SELECCIONAR MOTOR PRIMARIO"
        routes={props.allRoutes}
        selectedRouteId={props.primaryRoute.routeId}
        onSelect={(r) => props.onSelectPrimaryRoute(r.routeId)}
        onClose={() => setPickingPrimary(false)}
      />

      <RouteSelectorModal
        open={pickingFallback}
        title="SELECCIONAR MOTOR DE FALLBACK"
        routes={props.allRoutes}
        selectedRouteId={props.fallbackRoute?.routeId ?? ''}
        onSelect={(r) => props.onSelectFallbackRoute(r.routeId)}
        onClose={() => setPickingFallback(false)}
      />
    </div>
  );
}

function EndpointEditorRow({
  endpoint,
  isProbing,
  onSave,
  onDelete,
  onProbe,
  onSelectPrimary,
}: {
  endpoint: CustomEndpointEntity;
  isProbing: boolean;
  onSave: (ep: CustomEndpointEntity) => void;
  onDelete: (ep: CustomEndpointEntity) => void;
  onProbe: (ep: CustomEndpointEntity) => void;
  onSelectPrimary: () => void;
}) {
  const [name, setName] = useState(endpoint.name);
  const [baseUrl, setBaseUrl] = useState(endpoint.baseUrl);
  const [modelName, setModelName] = useState(endpoint.modelName);
  const [apiKey, setApiKey] = useState(endpoint.apiKey);

  return (
    <div className="rounded-md border border-[#2D3846] bg-[#12171D] p-3.5">
      <div className="grid gap-2.5 sm:grid-cols-4">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre"
          className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
        />
        <input
          type="url"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="Base URL (/v1)"
          className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
        />
        <input
          type="text"
          value={modelName}
          onChange={(e) => setModelName(e.target.value)}
          placeholder="Model ID"
          className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs font-mono-tabular text-[#EAF0F6]"
        />
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="API Key / Bearer (opcional)"
          className="rounded border border-[#2D3846] bg-[#0A0E11] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
        />
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-mono-tabular">
          {endpoint.lastProbeStatus ? (
            <span
              className={
                endpoint.lastProbeSuccess ? 'text-[#00E676]' : 'text-[#FF3D3D]'
              }
            >
              {endpoint.lastProbeStatus}
            </span>
          ) : (
            <span className="text-[#5D6F82]">Sin sondeo reciente</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSave({ ...endpoint, name, baseUrl, modelName, apiKey })}
            className="inline-flex items-center gap-1 rounded border border-[#2D3846] px-2.5 py-1 text-xs text-[#EAF0F6] hover:bg-[#222B36]"
          >
            <Save className="h-3 w-3" />
            Guardar
          </button>
          <button
            type="button"
            disabled={isProbing}
            onClick={() => onProbe({ ...endpoint, name, baseUrl, modelName, apiKey })}
            className="inline-flex items-center gap-1 rounded border border-[#00E5FF]/50 px-2.5 py-1 text-xs text-[#00E5FF] hover:bg-[#003B45]/40"
          >
            <Activity className="h-3 w-3" />
            {isProbing ? 'Sondeando...' : 'Probar'}
          </button>
          <button
            type="button"
            onClick={onSelectPrimary}
            className="rounded bg-[#FFB300] px-2.5 py-1 text-xs font-semibold text-[#0A0E11]"
          >
            Usar Primario
          </button>
          <button
            type="button"
            onClick={() => onDelete(endpoint)}
            className="rounded p-1 text-[#93A5B8] hover:text-[#FF3D3D]"
            aria-label={`Eliminar ${endpoint.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
