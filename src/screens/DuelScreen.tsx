import React, { useState } from 'react';
import { ArrowLeftRight, Trophy, Zap } from 'lucide-react';
import type {
  CompiledConstitution,
  DuelArenaState,
  EngineRoute,
} from '../types/warcore';
import { RouteSelectorModal, TacticalPanel } from '../components/TacticalUI';

interface DuelScreenProps {
  allRoutes: EngineRoute[];
  duelState: DuelArenaState;
  compiledConstitution: CompiledConstitution;
  onSelectDuelRoutes: (routeAId: string, routeBId: string) => void;
  onLaunchDuel: (prompt: string) => void;
}

export function DuelScreen({
  allRoutes,
  duelState,
  compiledConstitution,
  onSelectDuelRoutes,
  onLaunchDuel,
}: DuelScreenProps) {
  const [prompt, setPrompt] = useState(
    'Analiza en 4 viñetas cómo blindar un sistema multi-modelo contra caídas de proveedor sin perder el contexto ni las reglas.'
  );
  const [pickingA, setPickingA] = useState(false);
  const [pickingB, setPickingB] = useState(false);

  const routeALabel =
    allRoutes.find((r) => r.routeId === duelState.routeAId)?.displayLabel ??
    duelState.routeAId;
  const routeBLabel =
    allRoutes.find((r) => r.routeId === duelState.routeBId)?.displayLabel ??
    duelState.routeBId;

  const compA = duelState.competitorA;
  const compB = duelState.competitorB;
  const aWon =
    compA.isComplete &&
    compB.isComplete &&
    !compA.errorMessage &&
    (compB.errorMessage !== null || compA.totalLatencyMs <= compB.totalLatencyMs);
  const bWon =
    compA.isComplete &&
    compB.isComplete &&
    !compB.errorMessage &&
    (compA.errorMessage !== null || compB.totalLatencyMs < compA.totalLatencyMs);

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <TacticalPanel accent="amber">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-xl font-bold tracking-wide text-[#FFB300]">
              ARENA // DUELO DE MODELOS EN VIVO
            </h1>
            <span className="text-xs font-mono-tabular text-[#00E676]">
              SHA-256 Constitución: {compiledConstitution.shortHash}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#93A5B8]">
            Ejecuta la misma orden táctica y la misma Constitución en paralelo contra dos rutas reales para comparar latencia TTFT, velocidad total y disciplina de respuesta.
          </p>

          <div className="mt-4 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => setPickingA(true)}
              className="flex-1 rounded-md border border-[#00E5FF]/60 bg-[#12171D] px-4 py-2.5 text-left hover:bg-[#222B36] transition-colors"
            >
              <div className="text-xs text-[#93A5B8]">Motor A</div>
              <div className="mt-0.5 truncate text-sm font-semibold text-[#00E5FF]">
                {routeALabel}
              </div>
            </button>

            <ArrowLeftRight className="mx-auto h-5 w-5 shrink-0 text-[#FFB300]" />

            <button
              type="button"
              onClick={() => setPickingB(true)}
              className="flex-1 rounded-md border border-[#FFB300]/60 bg-[#12171D] px-4 py-2.5 text-left hover:bg-[#222B36] transition-colors"
            >
              <div className="text-xs text-[#93A5B8]">Motor B</div>
              <div className="mt-0.5 truncate text-sm font-semibold text-[#FFB300]">
                {routeBLabel}
              </div>
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="min-w-0 flex-1 rounded-md border border-[#2D3846] bg-[#0A0E11] px-3.5 py-2.5 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
            />
            <button
              type="button"
              disabled={duelState.isRunning || !prompt.trim()}
              onClick={() => onLaunchDuel(prompt)}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#FFB300] px-5 py-2.5 text-sm font-semibold text-[#0A0E11] hover:bg-[#FFD54F] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Zap className="h-4 w-4" />
              {duelState.isRunning ? 'Ejecutando Duelo...' : 'Lanzar Duelo'}
            </button>
          </div>
        </TacticalPanel>

        {/* Side-by-Side Live Arena */}
        <div className="grid gap-5 lg:grid-cols-2">
          {[
            { label: 'Motor A', comp: compA, won: aWon, accent: 'cyan' as const },
            { label: 'Motor B', comp: compB, won: bWon, accent: 'amber' as const },
          ].map(({ label, comp, won, accent }) => (
            <TacticalPanel key={label} accent={won ? 'emerald' : accent}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2D3846] pb-3">
                <div className="min-w-0">
                  <div className="text-xs font-mono-tabular text-[#93A5B8]">
                    {label} · {comp.routeLabel || 'Sin ejecutar'}
                  </div>
                  <div className="mt-0.5 flex items-center gap-3 text-xs font-mono-tabular text-[#EAF0F6]">
                    <span>TTFT: {comp.ttftMs} ms</span>
                    <span aria-hidden="true">·</span>
                    <span>Total: {comp.totalLatencyMs} ms</span>
                  </div>
                </div>
                {won && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#00E676]">
                    <Trophy className="h-4 w-4" />
                    Más rápido
                  </span>
                )}
              </div>

              {comp.errorMessage ? (
                <div className="mt-3 rounded border border-[#FF3D3D]/50 bg-[#4A1010]/30 p-3 text-xs text-[#FF3D3D]">
                  {comp.errorMessage}
                </div>
              ) : (
                <div className="mt-3 min-h-[220px] whitespace-pre-wrap text-sm leading-relaxed text-[#EAF0F6]">
                  {comp.outputText ||
                    (comp.isRunning
                      ? 'Esperando primer token...'
                      : 'Pulsa "Lanzar Duelo" para ejecutar ambos modelos en paralelo.')}
                </div>
              )}
            </TacticalPanel>
          ))}
        </div>
      </div>

      <RouteSelectorModal
        open={pickingA}
        title="SELECCIONAR MOTOR A"
        routes={allRoutes}
        selectedRouteId={duelState.routeAId}
        onSelect={(r) => onSelectDuelRoutes(r.routeId, duelState.routeBId)}
        onClose={() => setPickingA(false)}
      />

      <RouteSelectorModal
        open={pickingB}
        title="SELECCIONAR MOTOR B"
        routes={allRoutes}
        selectedRouteId={duelState.routeBId}
        onSelect={(r) => onSelectDuelRoutes(duelState.routeAId, r.routeId)}
        onClose={() => setPickingB(false)}
      />
    </div>
  );
}
