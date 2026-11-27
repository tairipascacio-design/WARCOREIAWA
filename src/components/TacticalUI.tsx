import React from 'react';
import { Check, Download, FileText, Lock, Send, X } from 'lucide-react';
import type { EngineRoute } from '../types/warcore';

interface TacticalPanelProps {
  children: React.ReactNode;
  className?: string;
  accent?: 'default' | 'amber' | 'cyan' | 'emerald' | 'crimson';
}

export function TacticalPanel({
  children,
  className = '',
  accent = 'default',
}: TacticalPanelProps) {
  const borderClass =
    accent === 'amber'
      ? 'border-[#FFB300]/50'
      : accent === 'cyan'
        ? 'border-[#00E5FF]/50'
        : accent === 'emerald'
          ? 'border-[#00E676]/50'
          : accent === 'crimson'
            ? 'border-[#FF3D3D]/60'
            : 'border-[#2D3846]';

  return (
    <section
      className={`rounded-lg border ${borderClass} bg-[#1A212A] p-4 sm:p-5 ${className}`}
    >
      {children}
    </section>
  );
}

interface RouteSelectorModalProps {
  open: boolean;
  title: string;
  routes: EngineRoute[];
  selectedRouteId: string;
  onSelect: (route: EngineRoute) => void;
  onClose: () => void;
}

export function RouteSelectorModal({
  open,
  title,
  routes,
  selectedRouteId,
  onSelect,
  onClose,
}: RouteSelectorModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-xl rounded-lg border border-[#2D3846] bg-[#12171D] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2D3846] px-5 py-3.5">
          <h3 className="font-display text-sm font-bold tracking-wide text-[#FFB300]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-[#93A5B8] hover:bg-[#222B36] hover:text-[#EAF0F6] transition-colors"
            aria-label="Cerrar selector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] divide-y divide-[#2D3846]/70 overflow-y-auto p-2">
          {routes.map((route) => {
            const isSelected = route.routeId === selectedRouteId;
            const kindLabel =
              route.kind === 'GEMINI_AI_LOGIC'
                ? 'Gemini'
                : route.kind === 'WARCORE_NEURAL_CORE'
                  ? 'Neural Core'
                  : 'Custom AI';
            return (
              <button
                key={route.routeId}
                type="button"
                onClick={() => {
                  onSelect(route);
                  onClose();
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-md px-3.5 py-3 text-left transition-colors ${
                  isSelected
                    ? 'bg-[#222B36] text-[#EAF0F6]'
                    : 'text-[#EAF0F6] hover:bg-[#1A212A]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{route.displayLabel}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-[#93A5B8] font-mono-tabular">
                    <span>{kindLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{route.modelName}</span>
                  </div>
                </div>
                {isSelected && (
                  <Check className="h-4 w-4 shrink-0 text-[#FFB300]" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface WebExportModalProps {
  open: boolean;
  onExportMarkdown: () => void;
  onExportWorkspaceJson: () => void;
  onSendWebhook: (url: string) => void;
  defaultWebhookUrl: string;
  onClose: () => void;
}

export function WebExportModal({
  open,
  onExportMarkdown,
  onExportWorkspaceJson,
  onSendWebhook,
  defaultWebhookUrl,
  onClose,
}: WebExportModalProps) {
  const [webhookUrl, setWebhookUrl] = React.useState(defaultWebhookUrl);

  React.useEffect(() => {
    setWebhookUrl(defaultWebhookUrl);
  }, [defaultWebhookUrl, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Exportar Sesión y Reportes"
    >
      <div className="w-full max-w-md rounded-lg border border-[#2D3846] bg-[#12171D] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2D3846] pb-3">
          <h3 className="font-display text-sm font-bold tracking-wide text-[#FFB300]">
            EXPORTAR SESIÓN Y TELEMETRÍA WEB
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#93A5B8] hover:bg-[#222B36] hover:text-[#EAF0F6]"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={() => {
              onExportMarkdown();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#FFB300] px-4 py-2.5 text-sm font-semibold text-[#0A0E11] hover:bg-[#FFD54F] transition-colors whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            Descargar Reporte SITREP (.md)
          </button>

          <button
            type="button"
            onClick={() => {
              onExportWorkspaceJson();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-[#00E5FF] px-4 py-2.5 text-sm font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Exportar Snapshot Completo (.json)
          </button>

          <div className="border-t border-[#2D3846] pt-3">
            <label className="block text-xs font-medium text-[#93A5B8]">
              Despachar a Webhook (n8n / Montana Cloud)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://mcloud.ai.studio/api/wh/warcore-sync"
                className="min-w-0 flex-1 rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-xs text-[#EAF0F6] placeholder-[#5D6F82] focus:border-[#FFB300] focus:outline-none"
              />
              <button
                type="button"
                disabled={!webhookUrl.trim()}
                onClick={() => {
                  onSendWebhook(webhookUrl.trim());
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#222B36] px-3 py-2 text-xs font-semibold text-[#EAF0F6] hover:bg-[#2D3846] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                Enviar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ConstitutionLockControl({
  shortHash,
  strictLock,
  onClick,
}: {
  shortHash: string;
  strictLock: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Abrir Constitución Unificada"
      className="inline-flex items-center gap-1.5 rounded-md border border-[#00E676]/50 bg-[#003D20]/40 px-2.5 py-1.5 text-xs font-medium text-[#00E676] hover:bg-[#003D20]/70 transition-colors whitespace-nowrap shrink-0 font-mono-tabular"
    >
      <Lock className="h-3.5 w-3.5" />
      <span>{strictLock ? 'LOCK' : 'STD'} · {shortHash.slice(0, 8)}</span>
    </button>
  );
}
