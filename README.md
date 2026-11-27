# WarCore AI — Consola Táctica Multi-Modelo (Web)

Aplicación web full-stack (**React + TypeScript + Tailwind CSS + Express**) reescrita desde el proyecto Android original preserving todas sus capacidades operativas, arquitectura cognitiva y estética táctica Obsidian/Amber/Cyan.

## Módulos Principales

- **Comando (`CommandScreen`)**: Chat táctico con streaming SSE en tiempo real, cambio rápido de agente y ruta primaria/respaldo, bloqueo SHA-256 de Constitución, aborto/limpieza de hilo y exportación SITREP Markdown / Workspace JSON / Webhook.
- **Agentes (`AgentsScreen`)**: Generador táctico asistido por IA con arquetipos y salida estructurada JSON, editor completo de agentes (Callsign, Clearance, ROE, Protocolo de Salida, Parámetros y Rutas) y roster CRUD con exportación JSON y payloads n8n.
- **Leyes (`ConstitutionScreen`)**: Matriz de paridad entre Gemini, endpoints OpenAI-compatibles, fallback automático y Foundry; compilación SHA-256 síncrona en vivo, modo Strict Lock y vista previa del prompt compilado.
- **Neural Foundry (`NeuralFoundryScreen`)**: Motor local en navegador (`Float32Array` Decoder-Only Transformer + entrenamiento con backpropagation y AdamW + tokenizador BPE byte-level + corpus fundacional MIT + suite de auditoría cognitiva + KnowledgeCore & MemoryEngine + exportación de artefactos `.warcore.json`) y puente remoto PyTorch/Cloud/Nexus.
- **Duelo (`DuelScreen`)**: Ejecución paralela en vivo entre dos rutas cualesquiera con métricas TTFT (ms), latencia total y verificación SHA-256.
- **Arsenal (`ArsenalScreen`)**: Configuración de rutas primarias/fallback, modelos Gemini (proxy seguro en servidor), endpoints OpenAI-compatibles (DeepSeek, Groq, OpenRouter, OpenAI, xAI, Ollama, Nexus), Montana Cloud y pruebas HMAC-SHA256 de webhooks.

## Desarrollo y Producción

```bash
npm install
npm run dev      # Inicia servidor Express + Vite HMR en puerto 3000
npm run lint     # Verificación TypeScript (tsc --noEmit)
npm run build    # Compila el cliente React para producción en dist/
npm start        # Sirve API y assets estáticos en producción (Node 22+)
```
