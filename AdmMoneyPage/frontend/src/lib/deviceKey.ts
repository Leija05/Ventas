/**
 * Llave secreta de este dispositivo (32 hex). Se genera una vez y se guarda en el navegador.
 * El servidor deriva de ella el código de instalación; la llave en sí nunca se comparte con el vendedor.
 */
const STORE = 'mp-device-key';
let memo = '';

export function getDeviceKey(): string {
  if (memo) return memo;
  try {
    const saved = localStorage.getItem(STORE);
    if (saved && /^[0-9a-f]{32}$/.test(saved)) return (memo = saved);
  } catch { /* sin storage */ }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  memo = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(STORE, memo); } catch { /* se usará solo en memoria */ }
  return memo;
}

export const deviceHeaders = (): Record<string, string> => ({ 'X-Device-Key': getDeviceKey() });

/** Abre un PDF protegido: lo descarga con la llave y lo muestra desde memoria (no pone la llave en la URL). */
export async function openPdf(url: string): Promise<void> {
  const win = window.open('', '_blank');
  try {
    const res = await fetch(url, { headers: deviceHeaders() });
    if (!res.ok) throw new Error('No se pudo generar el PDF.');
    const href = URL.createObjectURL(await res.blob());
    if (win) win.location.href = href; else window.open(href, '_blank');
  } catch (e) { win?.close(); throw e; }
}
