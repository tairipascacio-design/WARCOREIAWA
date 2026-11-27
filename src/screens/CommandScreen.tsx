import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Copy,
  Download,
  Send,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  AgentEntity,
  ChatStreamState,
  CompiledConstitution,
  EngineRoute,
  MissionMessageEntity,
} from '../types/warcore';
import {
  ConstitutionLockControl,
  RouteSelectorModal,
  WebExportModal,
} from '../components/TacticalUI';
import emblemImg from '../assets/images/warcore_emblem_1795747387969.jpg';
import bannerImg from '../assets/images/warcore_command_banner_1795747388046.jpg';

interface CommandScreenProps {
  agents: AgentEntity[];
  activeAgent: AgentEntity | null;
  allRoutes: EngineRoute[];
  primaryRoute: EngineRoute;
  fallbackRoute: EngineRoute | null;
  autoFallbackEnabled: boolean;
  compiledConstitution: CompiledConstitution;
  strictLockEnabled: boolean;
  messages: MissionMessageEntity[];
  chatStreamState: ChatStreamState;
  defaultWebhookUrl: string;
  onSendCommand: (prompt: string) => void;
  onAbortStream: () => void;
  onClearHistory: () => void;
  onSelectAgent: (agent: AgentEntity) => void;
  onSelectPrimaryRoute: (route: EngineRoute) => void;
  onOpenConstitution: () => void;
  onExportMarkdown: () => void;
  onExportWorkspaceJson: () => void;
  onSendWebhook: (url: string) => void;
  onNotify: (msg: string) => void;
}

const QUICK_ORDERS = [
  'Analiza nuestra arquitectura actual y detecta los 3 mayores riesgos operativos.',
  'Propón un plan de contingencia ante caída del proveedor primario.',
  'Audita la seguridad de los endpoints externos y define controles.',
];

export function CommandScreen({
  agents,
  activeAgent,
  allRoutes,
  primaryRoute,
  fallbackRoute,
  autoFallbackEnabled,
  compiledConstitution,
  strictLockEnabled,
  messages,
  chatStreamState,
  defaultWebhookUrl,
  onSendCommand,
  onAbortStream,
  onClearHistory,
  onSelectAgent,
  onSelectPrimaryRoute,
  onOpenConstitution,
  onExportMarkdown,
  onExportWorkspaceJson,
  onSendWebhook,
  onNotify,
}: CommandScreenProps) {
  const [prompt, setPrompt] = useState('');
  const [routePickerOpen, setRoutePickerOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const isBusy =
    chatStreamState.status === 'routing' || chatStreamState.status === 'streaming';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, chatStreamState]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isBusy) return;
    onSendCommand(prompt);
    setPrompt('');
  };

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
    onNotify('Contenido copiado al portapapeles.');
  };

  return (
    <div className="flex h-full flex-col">
      {/* Top Tactical Bar */}
      <div className="border-b border-[#2D3846] bg-[#12171D] px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!emblemFailed ? (
              <img
                src={emblemImg}
                alt="WarCore Emblem"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="h-9 w-9 shrink-0 rounded-md border border-[#2D3846] object-cover"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#FFB300]/50 bg-[#1A212A] font-display text-xs font-bold text-[#FFB300]">
                WC
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-base font-bold tracking-wide text-[#FFB300] truncate">
                SALA DE MANDO
              </h1>
              <p className="text-xs text-[#93A5B8] truncate font-mono-tabular">
                Agente: {activeAgent?.callsign ?? 'SIN AGENTE'} · Fallback:{' '}
                {autoFallbackEnabled ? fallbackRoute?.modelName ?? 'Gemini' : 'OFF'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#FFB300]/60 bg-[#FFB300]/10 px-3 py-1.5 text-xs font-semibold text-[#FFB300] hover:bg-[#FFB300]/20 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar
            </button>
            <ConstitutionLockControl
              shortHash={compiledConstitution.shortHash}
              strictLock={strictLockEnabled}
              onClick={onOpenConstitution}
            />
            <button
              type="button"
              onClick={onClearHistory}
              title="Limpiar hilo táctico"
              className="rounded-md border border-[#2D3846] p-1.5 text-[#93A5B8] hover:bg-[#222B36] hover:text-[#EAF0F6] transition-colors shrink-0"
              aria-label="Limpiar historial"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Agent Selector + Route Selector Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#2D3846]/60 pt-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {agents.map((ag) => {
              const active = activeAgent?.id === ag.id;
              return (
                <button
                  key={ag.id}
                  type="button"
                  onClick={() => onSelectAgent(ag)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#FFB300] text-[#0A0E11] font-semibold'
                      : 'bg-[#1A212A] text-[#93A5B8] border border-[#2D3846] hover:text-[#EAF0F6]'
                  }`}
                >
                  {ag.callsign}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setRoutePickerOpen(true)}
            className="inline-flex items-center gap-2 rounded-md border border-[#00E5FF]/50 bg-[#003B45]/40 px-3 py-1.5 text-xs font-medium text-[#00E5FF] hover:bg-[#003B45]/70 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>{primaryRoute.displayLabel}</span>
          </button>
        </div>
      </div>

      {/* Mission Thread Area */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-4">
          {messages.length === 0 && !isBusy ? (
            <div className="space-y-5">
              {/* Hero Command Banner */}
              <div className="relative overflow-hidden rounded-lg border border-[#2D3846] bg-[#12171D]">
                {!bannerFailed ? (
                  <img
                    src={bannerImg}
                    alt="WarCore Tactical Operations Console"
                    referrerPolicy="no-referrer"
                    onError={() => setBannerFailed(true)}
                    className="h-44 w-full object-cover opacity-65 sm:h-52"
                  />
                ) : (
                  <div className="h-44 w-full bg-gradient-to-br from-[#12171D] via-[#1A212A] to-[#0A0E11]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A0E11] via-[#0A0E11]/60 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5">
                  <div className="text-xs font-mono-tabular text-[#00E5FF]">
                    {activeAgent?.callsign ?? 'WARCORE'} · {activeAgent?.clearanceLevel ?? 'OMEGA'} · SHA {compiledConstitution.shortHash}
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold text-[#EAF0F6] sm:text-2xl">
                    {activeAgent?.roleTitle ?? 'Centro de Operaciones Tácticas'}
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-[#93A5B8]">
                    {activeAgent?.missionObjective ??
                      'Enrutamiento multi-modelo con Constitución unificada y fallback automático garantizado.'}
                  </p>
                </div>
              </div>

              {/* Quick Orders */}
              <div>
                <div className="mb-2 text-xs font-medium text-[#93A5B8]">
                  Órdenes rápidas de verificación
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {QUICK_ORDERS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onSendCommand(q)}
                      className="rounded-lg border border-[#2D3846] bg-[#1A212A] p-3.5 text-left text-xs leading-relaxed text-[#EAF0F6] hover:border-[#FFB300]/60 hover:bg-[#222B36] transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`rounded-lg border p-4 ${
                      isUser
                        ? 'ml-auto max-w-2xl border-[#FFB300]/40 bg-[#222B36]'
                        : msg.isError
                          ? 'border-[#FF3D3D]/60 bg-[#4A1010]/30'
                          : 'border-[#2D3846] bg-[#1A212A]'
                    }`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#93A5B8] font-mono-tabular">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={
                            isUser
                              ? 'font-semibold text-[#FFB300]'
                              : msg.isError
                                ? 'font-semibold text-[#FF3D3D]'
                                : 'font-semibold text-[#00E5FF]'
                          }
                        >
                          {isUser ? 'OPERADOR' : msg.routeLabel}
                        </span>
                        {!isUser && !msg.isError && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>TTFT {msg.ttftMs} ms</span>
                            <span aria-hidden="true">·</span>
                            <span>Total {msg.totalLatencyMs} ms</span>
                            <span aria-hidden="true">·</span>
                            <span>SHA {msg.constitutionSha256.slice(0, 8)}</span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => copyText(msg.content)}
                        className="rounded p-1 text-[#93A5B8] hover:bg-[#222B36] hover:text-[#EAF0F6]"
                        title="Copiar mensaje"
                        aria-label="Copiar mensaje"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {msg.wasFallback && (
                      <div className="mb-2.5 flex items-center gap-2 rounded border border-[#FFB300]/40 bg-[#4D3600]/30 px-2.5 py-1.5 text-xs text-[#FFD54F]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Fallback automático desde {msg.fallbackFrom}: {msg.fallbackReason}
                        </span>
                      </div>
                    )}

                    <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#EAF0F6]">
                      {msg.content}
                    </div>
                  </div>
                );
              })}

              {isBusy && (
                <div className="rounded-lg border border-[#00E5FF]/50 bg-[#1A212A] p-4">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs font-mono-tabular text-[#00E5FF]">
                    <span className="inline-flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5" />
                      {chatStreamState.status === 'routing'
                        ? `Enrutando hacia ${chatStreamState.activeRouteLabel}`
                        : `Streaming · ${chatStreamState.activeRouteLabel} · TTFT ${chatStreamState.ttftMs} ms`}
                    </span>
                    <span>SHA {chatStreamState.constitutionHash}</span>
                  </div>
                  {chatStreamState.status === 'streaming' &&
                    chatStreamState.fallbackBanner && (
                      <div className="mb-2 rounded border border-[#FFB300]/40 bg-[#4D3600]/30 px-2.5 py-1.5 text-xs text-[#FFD54F]">
                        {chatStreamState.fallbackBanner}
                      </div>
                    )}
                  <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#EAF0F6]">
                    {chatStreamState.status === 'streaming'
                      ? chatStreamState.partialText
                      : 'Aplicando Constitución y esperando primer token...'}
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Command Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-[#2D3846] bg-[#12171D] px-4 py-3 sm:px-6"
      >
        <div className="mx-auto flex max-w-4xl items-end gap-2.5">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder={`Orden táctica para ${activeAgent?.callsign ?? 'WarCore'}...`}
            className="min-w-0 flex-1 resize-none rounded-lg border border-[#2D3846] bg-[#0A0E11] px-3.5 py-2.5 text-sm text-[#EAF0F6] placeholder-[#5D6F82] focus:border-[#FFB300] focus:outline-none"
          />
          {isBusy ? (
            <button
              type="button"
              onClick={onAbortStream}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#FF3D3D] px-4 text-sm font-semibold text-white hover:bg-[#FF3D3D]/90 transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="h-4 w-4" />
              Abortar
            </button>
          ) : (
            <button
              type="submit"
              disabled={!prompt.trim()}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#FFB300] px-4 text-sm font-semibold text-[#0A0E11] hover:bg-[#FFD54F] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" />
              Ejecutar
            </button>
          )}
        </div>
      </form>

      <RouteSelectorModal
        open={routePickerOpen}
        title="MOTOR PRIMARIO (MISMA CONSTITUCIÓN)"
        routes={allRoutes}
        selectedRouteId={primaryRoute.routeId}
        onSelect={onSelectPrimaryRoute}
        onClose={() => setRoutePickerOpen(false)}
      />

      <WebExportModal
        open={exportModalOpen}
        defaultWebhookUrl={defaultWebhookUrl}
        onExportMarkdown={onExportMarkdown}
        onExportWorkspaceJson={onExportWorkspaceJson}
        onSendWebhook={onSendWebhook}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
}
