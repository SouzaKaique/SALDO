/**
 * Id aleatório. `crypto.randomUUID` só existe em HTTPS ou localhost; ao abrir
 * o app pelo IP da rede local usamos `getRandomValues`, que funciona sempre.
 */
export function novoId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
