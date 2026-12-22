import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../config/supabase';
import { imageForUpload } from '../utils/imageUriForUpload';

const BUCKET = 'joby';
const MAX_BYTES = 5 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

/**
 * Abre la galería y sube la imagen de una publicidad (proyecto de clientes, solo administradores).
 * Devuelve su dirección pública, o null si no se eligió ninguna. Si algo falla, lanza un error para mostrar.
 */
export async function pickAndUploadAdImage(aspect: [number, number]): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.8,
  });
  if (result.canceled) return null;

  const { body, contentType, size } = await imageForUpload(result.assets[0].uri, result.assets[0].mimeType);
  const extension = EXTENSIONS[contentType];
  if (!extension) throw new Error('Ese formato no se puede usar. Elegí una imagen JPG, PNG o WebP.');
  if (size > MAX_BYTES) throw new Error('La imagen pesa más de 5 MB. Elegí una más liviana.');

  // Sin el nombre original: Supabase rechaza los que tienen tildes o símbolos.
  const path = `area_images/${Date.now()}.${extension}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType });
  if (error) {
    console.error('[Storage] publicidad:', error.message);
    throw new Error('No se pudo subir la imagen. Revisá tu conexión y probá de nuevo.');
  }
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
