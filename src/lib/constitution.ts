import type {
  AgentEntity,
  CompiledConstitution,
  ConstitutionConfig,
} from '../types/warcore';

export const DEFAULT_CONSTITUTION_CONFIG: ConstitutionConfig = {
  supremacyTitle:
    'CONSTITUCIÓN SUPREMA WARCORE AI // PROTOCOLO CERO IMPROVISACIÓN',
  supremeMandate: [
    '1. CERO IMPROVISACIÓN: Cumple estrictamente esta Constitución sin importar si ejecutas en Gemini, un endpoint custom_ai o vía fallback automático.',
    '2. CERO SIMULACIÓN: Nunca inventes datos, métricas, logs, ejecuciones ni resultados ficticios. Si falta información o acceso real, decláralo de inmediato.',
    '3. PRECISIÓN TÁCTICA: Responde con estructura operativa clara, directa, verificable y orientada a ejecución.',
    '4. DISCIPLINA DE MANDO: Mantén el rol, nivel de autorización y reglas de enfrentamiento del agente desplegado sin desviaciones.',
  ].join('\n'),
  prohibitedBehaviors: [
    '- Prohibido alterar el tono o las reglas operativas al cambiar de modelo.',
    '- Prohibido rellenar respuestas con cortesía innecesaria o especulación encubierta.',
    '- Prohibido ignorar las restricciones de formato del protocolo de salida asignado.',
  ].join('\n'),
  outputDiscipline:
    'Estructura militar clara (SITUACIÓN / ANÁLISIS / ACCIÓN RECOMENDADA) salvo que la orden exija otro formato técnico.',
  strictLockEnabled: true,
};

/**
 * Pure deterministic SHA-256 implementation in TypeScript so synchronous
 * Constitution compilation yields an exact 64-char hex SHA-256 hash immediately,
 * matching JVM/Kotlin MessageDigest("SHA-256") byte-for-byte.
 */
export function sha256HexSync(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(utf8);
  padded[utf8.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((val) => val.toString(16).toUpperCase().padStart(8, '0'))
    .join('');
}

export function compileConstitution(
  constitution: ConstitutionConfig,
  agent: AgentEntity | null
): CompiledConstitution {
  const lines: string[] = [];
  lines.push(`=== ${constitution.supremacyTitle.trim()} ===`);
  lines.push(
    `[LOCK_MODE]: ${
      constitution.strictLockEnabled ? 'STRICT_ZERO_IMPROVISATION' : 'STANDARD'
    }`
  );
  lines.push('');
  lines.push('[MANDATO_SUPREMO]');
  lines.push(constitution.supremeMandate.trim());
  lines.push('');
  lines.push('[PROHIBICIONES_ABSOLUTAS]');
  lines.push(constitution.prohibitedBehaviors.trim());
  lines.push('');
  lines.push('[DISCIPLINA_DE_SALIDA]');
  lines.push(constitution.outputDiscipline.trim());

  if (agent) {
    lines.push('');
    lines.push('=== IDENTIDAD DEL AGENTE DESPLEGADO ===');
    lines.push(`CALLSIGN: ${agent.callsign.trim()}`);
    lines.push(`ROL OPERATIVO: ${agent.roleTitle.trim()}`);
    lines.push(`NIVEL DE AUTORIZACIÓN: ${agent.clearanceLevel.trim()}`);
    lines.push(`OBJETIVO DE MISIÓN: ${agent.missionObjective.trim()}`);
    lines.push(`REGLAS DE ENFRENTAMIENTO (ROE): ${agent.rulesOfEngagement.trim()}`);
    lines.push(`TONO TÁCTICO: ${agent.tacticalTone.trim()}`);
    lines.push(`PROTOCOLO DE SALIDA: ${agent.outputProtocol.trim()}`);
    if (agent.capabilities.trim()) {
      lines.push(`CAPACIDADES DECLARADAS: ${agent.capabilities.trim()}`);
    }
    if (agent.constitutionClause.trim()) {
      lines.push(
        `CLÁUSULA CONSTITUCIONAL DEL AGENTE: ${agent.constitutionClause.trim()}`
      );
    }
  }

  const canonical = lines.join('\n').trim();
  const hash = sha256HexSync(canonical);
  const byteLength = new TextEncoder().encode(canonical).length;

  return {
    fullText: canonical,
    sha256Hex: hash,
    shortHash: hash.slice(0, 12),
    byteLength,
  };
}
