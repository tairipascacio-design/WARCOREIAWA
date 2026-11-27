import React, { useState } from 'react';
import {
  Copy,
  Edit3,
  Play,
  Rocket,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AgentDraftForm,
  AgentEntity,
  EngineRoute,
} from '../types/warcore';
import { TACTICAL_ARCHETYPES } from '../types/warcore';
import { RouteSelectorModal, TacticalPanel } from '../components/TacticalUI';

interface AgentsScreenProps {
  agents: AgentEntity[];
  activeAgentId: number;
  allRoutes: EngineRoute[];
  primaryRoute: EngineRoute;
  draft: AgentDraftForm;
  agentGenState: {
    status: 'idle' | 'generating' | 'success' | 'error';
    label?: string;
    message?: string;
  };
  onUpdateDraft: (updater: (prev: AgentDraftForm) => AgentDraftForm) => void;
  onGenerateWithAi: () => void;
  onDeployAgent: (activateImmediately: boolean) => void;
  onResetDraft: () => void;
  onActivateAgent: (agent: AgentEntity) => void;
  onEditAgent: (agent: AgentEntity) => void;
  onDeleteAgent: (agent: AgentEntity) => void;
  onExportAgentJson: (agent: AgentEntity) => string;
  onExportN8nJson: (agent: AgentEntity) => string;
  onNotify: (msg: string) => void;
}

export function AgentsScreen({
  agents,
  activeAgentId,
  allRoutes,
  primaryRoute,
  draft,
  agentGenState,
  onUpdateDraft,
  onGenerateWithAi,
  onDeployAgent,
  onResetDraft,
  onActivateAgent,
  onEditAgent,
  onDeleteAgent,
  onExportAgentJson,
  onExportN8nJson,
  onNotify,
}: AgentsScreenProps) {
  const [pickingPrimary, setPickingPrimary] = useState(false);
  const [pickingFallback, setPickingFallback] = useState(false);

  const primaryLabel =
    allRoutes.find((r) => r.routeId === draft.assignedPrimaryRouteId)?.displayLabel ??
    draft.assignedPrimaryRouteId;
  const fallbackLabel =
    allRoutes.find((r) => r.routeId === draft.assignedFallbackRouteId)?.displayLabel ??
    draft.assignedFallbackRouteId;

  const copyPayload = (text: string, msg: string) => {
    navigator.clipboard.writeText(text);
    onNotify(msg);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold tracking-wide text-[#FFB300]">
              DESPLIEGUE DE AGENTES TÁCTICOS
            </h1>
            <p className="text-sm text-[#93A5B8]">
              Configura identidad, reglas de enfrentamiento (ROE), cláusulas constitucionales y rutas asignadas.
            </p>
          </div>
          {draft.editingAgentId > 0 && (
            <button
              type="button"
              onClick={onResetDraft}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3846] px-3 py-1.5 text-xs font-medium text-[#93A5B8] hover:text-[#EAF0F6] whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Cancelar edición
            </button>
          )}
        </div>

        {/* AI Tactical Field Generator */}
        <TacticalPanel accent="cyan">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#00E5FF]">
              Generador Táctico de Campos (IA)
            </h2>
            <span className="text-xs font-mono-tabular text-[#93A5B8]">
              Motor activo: {primaryRoute.modelName}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#93A5B8]">
            Describe la misión o elige un arquetipo base para generar automáticamente Callsign, ROE, Protocolo y Parámetros.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {TACTICAL_ARCHETYPES.map((arch) => (
              <button
                key={arch.id}
                type="button"
                onClick={() =>
                  onUpdateDraft((d) => ({ ...d, missionBriefInput: arch.briefPrompt }))
                }
                className="rounded-md border border-[#2D3846] bg-[#12171D] px-3 py-1.5 text-xs font-medium text-[#EAF0F6] hover:border-[#00E5FF]/60 transition-colors whitespace-nowrap"
              >
                {arch.title}
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <textarea
              rows={2}
              value={draft.missionBriefInput}
              onChange={(e) =>
                onUpdateDraft((d) => ({ ...d, missionBriefInput: e.target.value }))
              }
              placeholder="Ej: Agente auditor de infraestructura cloud, detección de fugas en IAM y endurecimiento de APIs..."
              className="min-w-0 flex-1 rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] placeholder-[#5D6F82] focus:border-[#00E5FF] focus:outline-none"
            />
            <button
              type="button"
              disabled={agentGenState.status === 'generating'}
              onClick={onGenerateWithAi}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#00E5FF] px-4 py-2.5 text-sm font-semibold text-[#0A0E11] hover:bg-[#00E5FF]/90 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4" />
              {agentGenState.status === 'generating'
                ? 'Generando...'
                : 'Generar con IA'}
            </button>
          </div>
          {agentGenState.status === 'error' && agentGenState.message && (
            <p className="mt-2 text-xs text-[#FF3D3D]">{agentGenState.message}</p>
          )}
        </TacticalPanel>

        {/* Agent Deployment Fields Form */}
        <TacticalPanel>
          <h2 className="font-display text-base font-bold text-[#EAF0F6]">
            {draft.editingAgentId > 0
              ? `Editando Agente #${draft.editingAgentId}`
              : 'Ficha de Despliegue del Agente'}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Callsign *
              </label>
              <input
                type="text"
                value={draft.callsign}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, callsign: e.target.value }))
                }
                placeholder="SENTINEL-02"
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Rol Operativo
              </label>
              <input
                type="text"
                value={draft.roleTitle}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, roleTitle: e.target.value }))
                }
                placeholder="Auditor de Seguridad"
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Nivel de Autorización
              </label>
              <select
                value={draft.clearanceLevel}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, clearanceLevel: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              >
                <option value="ALPHA">ALPHA</option>
                <option value="OMEGA">OMEGA</option>
                <option value="BLACK-OPS">BLACK-OPS</option>
                <option value="APEX">APEX</option>
              </select>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Objetivo de Misión *
              </label>
              <textarea
                rows={3}
                value={draft.missionObjective}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, missionObjective: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Reglas de Enfrentamiento (ROE)
              </label>
              <textarea
                rows={3}
                value={draft.rulesOfEngagement}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, rulesOfEngagement: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Tono Táctico
              </label>
              <input
                type="text"
                value={draft.tacticalTone}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, tacticalTone: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Protocolo de Salida
              </label>
              <input
                type="text"
                value={draft.outputProtocol}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, outputProtocol: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Capacidades Declaradas
              </label>
              <input
                type="text"
                value={draft.capabilities}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, capabilities: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#93A5B8]">
                Cláusula Constitucional del Agente
              </label>
              <input
                type="text"
                value={draft.constitutionClause}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, constitutionClause: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs text-[#93A5B8]">
                <span>Temperatura</span>
                <span className="font-mono-tabular text-[#EAF0F6]">
                  {draft.temperature.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={draft.temperature}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, temperature: Number(e.target.value) }))
                }
                className="mt-2 w-full accent-[#FFB300]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#93A5B8]">
                <span>Max Tokens</span>
                <span className="font-mono-tabular text-[#EAF0F6]">{draft.maxTokens}</span>
              </div>
              <input
                type="range"
                min={512}
                max={8192}
                step={256}
                value={draft.maxTokens}
                onChange={(e) =>
                  onUpdateDraft((d) => ({ ...d, maxTokens: Number(e.target.value) }))
                }
                className="mt-2 w-full accent-[#FFB300]"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setPickingPrimary(true)}
              className="rounded-md border border-[#2D3846] bg-[#12171D] px-3.5 py-2.5 text-left hover:border-[#FFB300]/60 transition-colors"
            >
              <div className="text-xs text-[#93A5B8]">Motor Primario Asignado</div>
              <div className="mt-0.5 truncate text-sm font-medium text-[#FFB300]">
                {primaryLabel}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPickingFallback(true)}
              className="rounded-md border border-[#2D3846] bg-[#12171D] px-3.5 py-2.5 text-left hover:border-[#00E5FF]/60 transition-colors"
            >
              <div className="text-xs text-[#93A5B8]">Motor Fallback Asignado</div>
              <div className="mt-0.5 truncate text-sm font-medium text-[#00E5FF]">
                {fallbackLabel}
              </div>
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onDeployAgent(true)}
              className="inline-flex items-center gap-2 rounded-md bg-[#FFB300] px-4 py-2.5 text-sm font-semibold text-[#0A0E11] hover:bg-[#FFD54F] transition-colors whitespace-nowrap"
            >
              <Rocket className="h-4 w-4" />
              Desplegar y Activar
            </button>
            <button
              type="button"
              onClick={() => onDeployAgent(false)}
              className="inline-flex items-center gap-2 rounded-md border border-[#2D3846] bg-[#222B36] px-4 py-2.5 text-sm font-medium text-[#EAF0F6] hover:bg-[#2D3846] transition-colors whitespace-nowrap"
            >
              Guardar en Roster
            </button>
          </div>
        </TacticalPanel>

        {/* Deployed Agents Roster */}
        <div className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#EAF0F6]">
            Roster de Agentes Desplegados ({agents.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {agents.map((ag) => {
              const isActive = ag.id === activeAgentId;
              return (
                <TacticalPanel
                  key={ag.id}
                  accent={isActive ? 'amber' : 'default'}
                  className="flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-[#EAF0F6]">
                          {ag.callsign}
                        </h3>
                        <div className="mt-0.5 text-xs text-[#93A5B8] font-mono-tabular">
                          {ag.roleTitle} · {ag.clearanceLevel}
                          {isActive ? ' · ACTIVO EN MANDO' : ''}
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-sm text-[#EAF0F6]">{ag.missionObjective}</p>
                    <p className="mt-2 text-xs text-[#93A5B8] font-mono-tabular">
                      Protocolo: {ag.outputProtocol}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#2D3846]/70 pt-3">
                    <button
                      type="button"
                      onClick={() => onActivateAgent(ag)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#FFB300] px-3 py-1.5 text-xs font-semibold text-[#0A0E11] hover:bg-[#FFD54F] whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Activar
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditAgent(ag)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3846] px-2.5 py-1.5 text-xs text-[#EAF0F6] hover:bg-[#222B36] whitespace-nowrap"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyPayload(onExportAgentJson(ag), `JSON de ${ag.callsign} copiado.`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3846] px-2.5 py-1.5 text-xs text-[#93A5B8] hover:text-[#EAF0F6] whitespace-nowrap"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      JSON
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyPayload(
                          onExportN8nJson(ag),
                          `Payload n8n de ${ag.callsign} copiado.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3846] px-2.5 py-1.5 text-xs text-[#00E5FF] hover:bg-[#003B45]/40 whitespace-nowrap"
                    >
                      n8n
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAgent(ag)}
                      className="ml-auto rounded p-1.5 text-[#93A5B8] hover:bg-[#4A1010]/50 hover:text-[#FF3D3D]"
                      aria-label={`Eliminar ${ag.callsign}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </TacticalPanel>
              );
            })}
          </div>
        </div>
      </div>

      <RouteSelectorModal
        open={pickingPrimary}
        title="MOTOR PRIMARIO DEL AGENTE"
        routes={allRoutes}
        selectedRouteId={draft.assignedPrimaryRouteId}
        onSelect={(r) =>
          onUpdateDraft((d) => ({ ...d, assignedPrimaryRouteId: r.routeId }))
        }
        onClose={() => setPickingPrimary(false)}
      />

      <RouteSelectorModal
        open={pickingFallback}
        title="MOTOR FALLBACK DEL AGENTE"
        routes={allRoutes}
        selectedRouteId={draft.assignedFallbackRouteId}
        onSelect={(r) =>
          onUpdateDraft((d) => ({ ...d, assignedFallbackRouteId: r.routeId }))
        }
        onClose={() => setPickingFallback(false)}
      />
    </div>
  );
}
