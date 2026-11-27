import React, { useEffect } from 'react';
import {
  Bot,
  Cpu,
  Scale,
  Settings2,
  Swords,
  Terminal,
  X,
} from 'lucide-react';
import type { WarCoreTab } from './types/warcore';
import { useWarCoreStore } from './hooks/useWarCoreStore';
import { CommandScreen } from './screens/CommandScreen';
import { AgentsScreen } from './screens/AgentsScreen';
import { ConstitutionScreen } from './screens/ConstitutionScreen';
import { NeuralFoundryScreen } from './screens/NeuralFoundryScreen';
import { DuelScreen } from './screens/DuelScreen';
import { ArsenalScreen } from './screens/ArsenalScreen';
import emblemImg from './assets/images/warcore_emblem_1795747387969.jpg';

const NAV_ITEMS: Array<{
  id: WarCoreTab;
  label: string;
  shortLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'command', label: 'Comando', shortLabel: 'Mando', Icon: Terminal },
  { id: 'agents', label: 'Agentes', shortLabel: 'Agentes', Icon: Bot },
  { id: 'constitution', label: 'Leyes', shortLabel: 'Leyes', Icon: Scale },
  { id: 'foundry', label: 'Neural Foundry', shortLabel: 'Foundry', Icon: Cpu },
  { id: 'duel', label: 'Duelo', shortLabel: 'Duelo', Icon: Swords },
  { id: 'arsenal', label: 'Arsenal', shortLabel: 'Arsenal', Icon: Settings2 },
];

export default function App() {
  const app = useWarCoreStore();
  const { snackbarMessage, consumeSnackbar } = app;

  useEffect(() => {
    if (!snackbarMessage) return;
    const timer = window.setTimeout(() => consumeSnackbar(), 4200);
    return () => window.clearTimeout(timer);
  }, [snackbarMessage, consumeSnackbar]);

  const defaultWebhookUrl =
    app.store.settings.n8nWebhookUrl.trim() ||
    (app.store.settings.montanaCloudUrl.trim()
      ? `${app.store.settings.montanaCloudUrl.trim().replace(/\/+$/, '')}/wh/${app.store.settings.montanaWebhookSlug || 'warcore-sync'}`
      : '');

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0A0E11] text-[#E6EDF3] md:flex-row">
      {/* Desktop Navigation Rail */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-[#242F3D] bg-[#0D1217] md:flex">
        <div className="flex items-center gap-3 border-b border-[#242F3D] px-4 py-4">
          <img
            src={emblemImg}
            alt="WarCore AI"
            className="h-9 w-9 shrink-0 rounded-md border border-[#FFB300]/50 object-cover"
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold tracking-wider text-[#FFB300]">
              WARCORE AI
            </div>
            <div className="truncate font-mono-tabular text-[11px] text-[#93A5B8]">
              {app.activeAgent?.callsign ?? 'SENTINEL-01'}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-2.5" aria-label="Navegación principal">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = app.currentTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => app.setCurrentTab(id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#FFB300]/15 text-[#FFB300] border border-[#FFB300]/50'
                    : 'text-[#93A5B8] border border-transparent hover:bg-[#1A212A] hover:text-[#E6EDF3]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#242F3D] px-4 py-3 text-xs">
          <div className="text-[#93A5B8]">Ruta primaria</div>
          <div className="mt-0.5 truncate font-medium text-[#00E5FF]">
            {app.primaryRoute.displayLabel}
          </div>
          <div className="mt-2 flex items-center justify-between font-mono-tabular text-[11px] text-[#00E676]">
            <span>SHA Constitución</span>
            <span>{app.compiledConstitution.shortHash}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="min-h-0 flex-1 overflow-hidden">
        {app.currentTab === 'command' && (
          <CommandScreen
            agents={app.store.agents}
            activeAgent={app.activeAgent}
            allRoutes={app.allRoutes}
            primaryRoute={app.primaryRoute}
            fallbackRoute={app.fallbackRoute}
            autoFallbackEnabled={app.store.settings.autoFallbackEnabled}
            compiledConstitution={app.compiledConstitution}
            strictLockEnabled={app.store.settings.constitution.strictLockEnabled}
            messages={app.activeMessages}
            chatStreamState={app.chatStreamState}
            defaultWebhookUrl={defaultWebhookUrl}
            onSendCommand={app.sendMissionCommand}
            onAbortStream={app.abortActiveGeneration}
            onClearHistory={app.clearMissionThread}
            onSelectAgent={(agent) => app.selectAgent(agent, true)}
            onSelectPrimaryRoute={(route) => app.selectPrimaryRoute(route.routeId)}
            onOpenConstitution={() => app.setCurrentTab('constitution')}
            onExportMarkdown={app.exportSessionMarkdown}
            onExportWorkspaceJson={app.exportWorkspaceSnapshotJson}
            onSendWebhook={(url) =>
              app.sendWebhookEvent(
                url,
                app.store.settings.n8nWebhookSecret || app.store.settings.montanaWebhookSecret,
                app.store.settings.nexusSignatureHeader,
                {
                  event: 'warcore_command_sitrep',
                  agent: app.activeAgent?.callsign ?? 'WARCORE',
                  route: app.primaryRoute.displayLabel,
                  constitution_sha256: app.compiledConstitution.sha256Hex,
                  messages: app.activeMessages.slice(-20),
                  timestamp: new Date().toISOString(),
                }
              )
            }
            onNotify={app.notify}
          />
        )}

        {app.currentTab === 'agents' && (
          <AgentsScreen
            agents={app.store.agents}
            activeAgentId={app.activeAgent?.id ?? 0}
            allRoutes={app.allRoutes}
            primaryRoute={app.primaryRoute}
            draft={app.agentDraft}
            agentGenState={app.agentGenState}
            onUpdateDraft={app.updateAgentDraft}
            onGenerateWithAi={app.generateAgentFieldsWithAi}
            onDeployAgent={app.deployDraftAgent}
            onResetDraft={app.resetAgentDraft}
            onActivateAgent={(agent) => {
              app.selectAgent(agent, true);
              app.setCurrentTab('command');
              app.notify(`Agente ${agent.callsign} activado en Sala de Mando.`);
            }}
            onEditAgent={app.loadAgentIntoEditor}
            onDeleteAgent={app.deleteAgent}
            onExportAgentJson={app.buildAgentExportJson}
            onExportN8nJson={app.buildN8nAgentPayloadJson}
            onNotify={app.notify}
          />
        )}

        {app.currentTab === 'constitution' && (
          <ConstitutionScreen
            savedConfig={app.store.settings.constitution}
            activeAgent={app.activeAgent}
            primaryRoute={app.primaryRoute}
            fallbackRoute={app.fallbackRoute}
            onSaveConstitution={app.saveConstitution}
            onResetDefault={app.resetConstitutionToDefault}
            onNotify={app.notify}
          />
        )}

        {app.currentTab === 'foundry' && (
          <NeuralFoundryScreen
            mode={app.store.settings.neuralFoundryMode}
            health={app.localEngineHealth}
            models={app.store.foundryModels}
            datasets={app.store.foundryDatasets}
            deployedLocalModelId={app.store.deployedLocalModelId}
            tokenizersByModel={app.store.tokenizersByModel}
            trainingMetrics={app.trainingMetrics}
            lastEvalResult={app.lastEvalResult}
            lastInferenceOutput={app.lastInferenceOutput}
            statusBanner={app.foundryStatusBanner}
            useCognitiveArchitecture={app.useCognitiveArchitecture}
            knowledgeTriples={app.store.knowledgeTriples}
            memories={app.store.memories}
            recentToolLogs={app.recentToolLogs}
            lastBenchmarkReport={app.lastBenchmarkReport}
            exportedArtifacts={app.store.exportedArtifacts}
            cloudDeployments={app.store.cloudDeployments}
            nexusOutbox={app.store.nexusOutbox}
            cloudBridgeStatus={app.cloudBridgeStatus}
            serviceUrl={app.store.settings.neuralFoundryUrl}
            inferenceToken={app.store.settings.neuralInferenceToken}
            adminToken={app.store.settings.neuralAdminToken}
            n8nWebhookUrl={app.store.settings.n8nWebhookUrl}
            n8nWebhookSecret={app.store.settings.n8nWebhookSecret}
            onSelectMode={app.setFoundryMode}
            onSaveConnection={app.saveFoundryConnection}
            onCheckHealth={app.checkFoundryHealth}
            onLoadFoundationalCorpus={app.loadFoundationalCorpus}
            onRegisterDataset={app.registerDataset}
            onCreateModel={app.createFoundryModel}
            onTrainTokenizer={app.trainFoundryTokenizer}
            onStartTraining={app.startFoundryTraining}
            onStopTraining={app.stopFoundryTraining}
            onEvaluateModel={app.evaluateFoundryModel}
            onDeployModel={app.deployFoundryModel}
            onTestInference={app.testFoundryInference}
            onToggleCognitiveMode={app.setUseCognitiveArchitecture}
            onRunCognitiveAudit={app.runCognitiveAudit}
            onAssertKnowledge={app.assertKnowledge}
            onPruneMemory={app.pruneOrClearMemory}
            onExportArtifact={app.exportFoundryArtifact}
            onDeployToMcCloud={app.deployArtifactToMcCloud}
            onFlushNexusOutbox={() => app.enqueueAndFlushNexusOutbox('foundry_sync')}
          />
        )}

        {app.currentTab === 'duel' && (
          <DuelScreen
            allRoutes={app.allRoutes}
            duelState={app.duelState}
            compiledConstitution={app.compiledConstitution}
            onSelectDuelRoutes={app.setDuelRoutes}
            onLaunchDuel={app.launchModelDuel}
          />
        )}

        {app.currentTab === 'arsenal' && (
          <ArsenalScreen
            settings={app.store.settings}
            endpoints={app.store.endpoints}
            allRoutes={app.allRoutes}
            primaryRoute={app.primaryRoute}
            fallbackRoute={app.fallbackRoute}
            probingEndpointIds={app.probingEndpointIds}
            geminiProbeStatus={app.geminiProbeStatus}
            geminiProbeSuccess={app.geminiProbeSuccess}
            isProbingGemini={app.isProbingGemini}
            montanaCloudState={app.montanaCloudState}
            nexusBridgeState={app.nexusBridgeState}
            onSelectPrimaryRoute={app.selectPrimaryRoute}
            onSelectFallbackRoute={app.selectFallbackRoute}
            onToggleAutoFallback={app.setAutoFallbackEnabled}
            onUpdateCustomGeminiId={app.updateCustomGeminiId}
            onProbeGemini={app.probeGeminiFreeTier}
            onAddPresetEndpoint={app.addPresetEndpoint}
            onSaveEndpoint={app.saveEndpoint}
            onDeleteEndpoint={app.deleteEndpoint}
            onProbeEndpoint={app.probeEndpoint}
            onSaveMontanaCloudConfig={app.saveMontanaCloudConfig}
            onProbeMontanaCloudHealth={app.probeMontanaCloudHealth}
            onSaveNexusBridgeConfig={app.saveNexusBridgeConfig}
            onProbeNexusBridge={app.probeNexusBridge}
            onSendTestWebhook={app.sendWebhookEvent}
            onExportWorkspaceSnapshot={app.exportWorkspaceSnapshotJson}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="grid shrink-0 grid-cols-6 border-t border-[#242F3D] bg-[#0D1217] md:hidden"
        aria-label="Navegación móvil"
      >
        {NAV_ITEMS.map(({ id, shortLabel, Icon }) => {
          const active = app.currentTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => app.setCurrentTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium whitespace-nowrap ${
                active ? 'text-[#FFB300] bg-[#FFB300]/10' : 'text-[#93A5B8]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Tactical Notification Snackbar */}
      {snackbarMessage && (
        <div
          role="status"
          className="fixed right-4 bottom-16 z-50 flex max-w-md items-center gap-3 rounded-md border border-[#FFB300]/60 bg-[#1A212A] px-4 py-2.5 text-sm text-[#E6EDF3] shadow-xl md:bottom-4"
        >
          <span className="flex-1">{snackbarMessage}</span>
          <button
            type="button"
            onClick={consumeSnackbar}
            aria-label="Cerrar notificación"
            className="rounded p-1 text-[#93A5B8] hover:bg-[#222B36] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
