import * as FileSystem from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

/**
 * Llave secreta de este dispositivo (32 hex), generada una vez y guardada localmente.
 * El servidor deriva de ella el código de instalación; la llave nunca se comparte con el vendedor.
 */
const NAME = 'mp_device_key';
let memo = '';

async function read(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return typeof window !== 'undefined' ? window.localStorage.getItem(NAME) : null;
    if (!FileSystem.documentDirectory) return null;
    const uri = `${FileSystem.documentDirectory}${NAME}.txt`;
    return (await FileSystem.getInfoAsync(uri)).exists ? await FileSystem.readAsStringAsync(uri) : null;
  } catch { return null; }
}

async function write(value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') { window.localStorage.setItem(NAME, value); return; }
    if (FileSystem.documentDirectory) await FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}${NAME}.txt`, value);
  } catch { /* se usará solo en memoria esta sesión */ }
}

export async function getDeviceKey(): Promise<string> {
  if (memo) return memo;
  const saved = await read();
  if (saved && /^[0-9a-f]{32}$/.test(saved.trim())) return (memo = saved.trim());
  memo = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  await write(memo);
  return memo;
}

export const deviceHeaders = async (): Promise<Record<string, string>> => ({ 'X-Device-Key': await getDeviceKey() });

/** Llave ya cargada en memoria (se carga con la primera petición a la API). */
export const deviceKeySync = (): string => memo;
