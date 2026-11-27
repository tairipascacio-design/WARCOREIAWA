import React, { useEffect, useMemo, useState } from 'react';
import { Copy, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import type { AgentEntity, ConstitutionConfig, EngineRoute } from '../types/warcore';
import { compileConstitution } from '../lib/constitution';
import { TacticalPanel } from '../components/TacticalUI';

interface ConstitutionScreenProps {
  savedConfig: ConstitutionConfig;
  activeAgent: AgentEntity | null;
  primaryRoute: EngineRoute;
  fallbackRoute: EngineRoute | null;
  onSaveConstitution: (config: ConstitutionConfig) => void;
  onResetDefault: () => void;
  onNotify: (msg: string) => void;
}

export function ConstitutionScreen({
  savedConfig,
  activeAgent,
  primaryRoute,
  fallbackRoute,
  onSaveConstitution,
  onResetDefault,
  onNotify,
}: ConstitutionScreenProps) {
  const [title, setTitle] = useState(savedConfig.supremacyTitle);
  const [mandate, setMandate] = useState(savedConfig.supremeMandate);
  const [prohibited, setProhibited] = useState(savedConfig.prohibitedBehaviors);
  const [discipline, setDiscipline] = useState(savedConfig.outputDiscipline);
  const [strictLock, setStrictLock] = useState(savedConfig.strictLockEnabled);

  useEffect(() => {
    setTitle(savedConfig.supremacyTitle);
    setMandate(savedConfig.supremeMandate);
    setProhibited(savedConfig.prohibitedBehaviors);
    setDiscipline(savedConfig.outputDiscipline);
    setStrictLock(savedConfig.strictLockEnabled);
  }, [savedConfig]);

  const previewCompiled = useMemo(
    () =>
      compileConstitution(
        {
          supremacyTitle: title,
          supremeMandate: mandate,
          prohibitedBehaviors: prohibited,
          outputDiscipline: discipline,
          strictLockEnabled: strictLock,
        },
        activeAgent
      ),
    [title, mandate, prohibited, discipline, strictLock, activeAgent]
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConstitution({
      supremacyTitle: title,
      supremeMandate: mandate,
      prohibitedBehaviors: prohibited,
      outputDiscipline: discipline,
      strictLockEnabled: strictLock,
    });
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="font-display text-xl font-bold tracking-wide text-[#FFB300]">
            CONSTITUCIÓN UNIFICADA Y PARIDAD DE MOTORES
          </h1>
          <p className="text-sm text-[#93A5B8]">
            Las mismas reglas supremas se compilan e inyectan idénticamente en Gemini, endpoints OpenAI-compatibles, fallback automático y Foundry.
          </p>
        </div>

        {/* Parity Audit Matrix */}
        <TacticalPanel accent="emerald">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#00E676]">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="font-display text-sm font-bold tracking-wide">
                PARIDAD CONSTITUCIONAL CERO IMPROVISACIÓN
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(previewCompiled.fullText);
                onNotify('Constitución compilada copiada.');
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2D3846] px-2.5 py-1 text-xs text-[#EAF0F6] hover:bg-[#222B36] whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar compilado
            </button>
          </div>

          <div className="mt-3 space-y-1 text-xs font-mono-tabular">
            <div className="break-all text-[#00E5FF]">
              SHA-256 ACTIVO: {previewCompiled.sha256Hex}
            </div>
            <div className="text-[#93A5B8]">
              Tamaño canónico: {previewCompiled.byteLength} bytes · Agente inyectado:{' '}
              {activeAgent?.callsign ?? 'Ninguno'}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#2D3846] text-[#93A5B8]">
                  <th className="py-2 pr-4 font-medium">Ruta de Ejecución</th>
                  <th className="py-2 pr-4 font-medium">Mecanismo de Inyección</th>
                  <th className="py-2 font-medium text-right">Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2D3846]/60 font-mono-tabular">
                <tr>
                  <td className="py-2.5 pr-4 text-[#EAF0F6]">
                    1. Gemini ({primaryRoute.modelName})
                  </td>
                  <td className="py-2.5 pr-4 text-[#93A5B8]">
                    config.systemInstruction = compiled
                  </td>
                  <td className="py-2.5 text-right text-[#00E676]">
                    {previewCompiled.shortHash}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#EAF0F6]">
                    2. External custom_ai (DeepSeek/OpenAI/Groq/Ollama)
                  </td>
                  <td className="py-2.5 pr-4 text-[#93A5B8]">
                    messages[0] = {'{ role: "system", content: compiled }'}
                  </td>
                  <td className="py-2.5 text-right text-[#00E676]">
                    {previewCompiled.shortHash}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[#EAF0F6]">
                    3. Fallback Automático ({fallbackRoute?.modelName ?? 'Gemini Free'})
                  </td>
                  <td className="py-2.5 pr-4 text-[#93A5B8]">
                    Cadena determinista con mismo compiled SHA-256
                  </td>
                  <td className="py-2.5 text-right text-[#00E676]">
                    {previewCompiled.shortHash}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </TacticalPanel>

        {/* Editable Constitution Form */}
        <form onSubmit={handleSave}>
          <TacticalPanel>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2D3846] pb-3">
              <h2 className="font-display text-base font-bold text-[#EAF0F6]">
                Directivas Supremas Editables
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#EAF0F6]">
                <input
                  type="checkbox"
                  checked={strictLock}
                  onChange={(e) => setStrictLock(e.target.checked)}
                  className="h-4 w-4 accent-[#00E676]"
                />
                <span>Bloqueo Estricto (Strict Zero-Improvisation)</span>
              </label>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#93A5B8]">
                  Título de Supremacía
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#93A5B8]">
                  Mandato Supremo
                </label>
                <textarea
                  rows={5}
                  value={mandate}
                  onChange={(e) => setMandate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#93A5B8]">
                  Prohibiciones Absolutas
                </label>
                <textarea
                  rows={4}
                  value={prohibited}
                  onChange={(e) => setProhibited(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#93A5B8]">
                  Disciplina de Salida Global
                </label>
                <textarea
                  rows={2}
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#2D3846] bg-[#0A0E11] px-3 py-2 text-sm text-[#EAF0F6] focus:border-[#FFB300] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-md bg-[#FFB300] px-4 py-2.5 text-sm font-semibold text-[#0A0E11] hover:bg-[#FFD54F] transition-colors whitespace-nowrap"
              >
                <Save className="h-4 w-4" />
                Guardar Constitución
              </button>
              <button
                type="button"
                onClick={onResetDefault}
                className="inline-flex items-center gap-2 rounded-md border border-[#2D3846] px-4 py-2.5 text-sm text-[#93A5B8] hover:text-[#EAF0F6] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                Restaurar por Defecto
              </button>
            </div>
          </TacticalPanel>
        </form>

        {/* Live Compiled Preview */}
        <TacticalPanel>
          <h2 className="font-display text-sm font-bold text-[#00E5FF]">
            Vista Previa del System Prompt Compilado
          </h2>
          <pre className="mt-3 max-h-80 overflow-auto rounded-md border border-[#2D3846] bg-[#0A0E11] p-3.5 text-xs leading-relaxed text-[#93A5B8] font-mono-tabular whitespace-pre-wrap">
            {previewCompiled.fullText}
          </pre>
        </TacticalPanel>
      </div>
    </div>
  );
}
