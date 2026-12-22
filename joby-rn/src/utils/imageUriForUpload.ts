import { Platform } from 'react-native';
import { readAsStringAsync, EncodingType } from 'expo-file-system/legacy';

/** URIs de galería/cámara que no se pueden leer bien con `fetch` en nativo. */
export function isDeviceLocalUri(uri: string): boolean {
  if (!uri) return false;
  const u = uri.trim();
  if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('blob:') || u.startsWith('data:')) {
    return false;
  }
  return (
    u.startsWith('file:') ||
    u.startsWith('content:') ||
    u.startsWith('ph:') ||
    u.startsWith('assets-library:')
  );
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s/g, ''));
  const len = binary.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function blobToBase64(blob: Blob): Promise<{ base64: string; mime: string }> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return { base64: btoa(binary), mime: blob.type || 'image/jpeg' };
}

/**
 * Lee una imagen como base64 + mime para la Edge Function `register-worker`.
 * En Android/iOS usa `expo-file-system` para `content://` / `file://` (fetch suele fallar).
 */
export async function profileSourceToBase64(
  source: string | Blob,
  mimeHint?: string
): Promise<{ base64: string; mime: string }> {
  if (typeof source !== 'string') {
    return blobToBase64(source);
  }

  const uri = source;

  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    const blob = await response.blob();
    return blobToBase64(blob);
  }

  if (isDeviceLocalUri(uri)) {
    const base64 = await readAsStringAsync(uri, {
      encoding: EncodingType.Base64,
    });
    return { base64, mime: mimeHint?.trim() || 'image/jpeg' };
  }

  const response = await fetch(uri);
  const blob = await response.blob();
  return blobToBase64(blob);
}

/**
 * Imagen lista para `storage.upload`. En Android/iOS va como ArrayBuffer:
 * React Native no puede crear un Blob a partir de bytes y la subida fallaba.
 */
export async function imageForUpload(
  source: string | Blob,
  mimeHint?: string
): Promise<{ body: Blob | ArrayBuffer; contentType: string; size: number }> {
  if (typeof source === 'string' && Platform.OS !== 'web' && isDeviceLocalUri(source)) {
    const base64 = await readAsStringAsync(source, { encoding: EncodingType.Base64 });
    const bytes = base64ToUint8Array(base64);
    return { body: bytes.buffer as ArrayBuffer, contentType: mimeHint?.trim() || 'image/jpeg', size: bytes.byteLength };
  }
  const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
  return { body: blob, contentType: blob.type || mimeHint?.trim() || 'image/jpeg', size: blob.size };
}
