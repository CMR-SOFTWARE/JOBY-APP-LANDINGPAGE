import { workerSupabase } from '../config/supabase';
import { getWorkerAuthUser } from '../auth/workerSession';
import { sourceToBlobForStorage } from '../utils/imageUriForUpload';

const BUCKET = 'joby';

function publicUrlToPath(imageUrl: string): string {
  const marker = `/object/public/${BUCKET}/`;
  const i = imageUrl.indexOf(marker);
  if (i >= 0) return decodeURIComponent(imageUrl.slice(i + marker.length));
  return imageUrl;
}

/** Subida de imágenes al bucket `joby` de Supabase Storage (sin Firebase). */
export class SupabaseStorageService {
  static async uploadProfileImage(
    source: string | Blob,
    opts?: { contentType?: string }
  ): Promise<string> {
    try {
      const user = getWorkerAuthUser();
      if (!user) throw new Error('Usuario no autenticado');

      let ext = 'jpg';
      let blob: Blob;

      if (typeof source === 'string') {
        blob = await sourceToBlobForStorage(source, opts?.contentType);
        const mime = (blob.type || opts?.contentType || '').toLowerCase();
        ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      } else {
        blob = source;
        const sourceAny = source as Blob & { name?: string; type?: string };
        const fileName = sourceAny?.name;
        const mimeType = sourceAny?.type;
        ext =
          fileName?.split('.').pop()?.toLowerCase() ||
          mimeType?.split('/').pop()?.toLowerCase() ||
          'jpg';
      }

      let safeExt = ext === 'jpeg' ? 'jpg' : ext;
      if (!['jpg', 'png', 'webp'].includes(safeExt)) safeExt = 'jpg';
      const path = `profile_images/${user.id}_${Date.now()}.${safeExt}`;

      console.log('📷 Subiendo imagen de perfil:', path);

      const contentType = opts?.contentType || blob.type || 'image/jpeg';

      const { error: upErr } = await workerSupabase.storage.from(BUCKET).upload(path, blob, {
        upsert: true,
        contentType,
      });
      if (upErr) throw upErr;

      const { data } = workerSupabase.storage.from(BUCKET).getPublicUrl(path);
      const downloadUrl = data.publicUrl;
      console.log('🔗 URL obtenida:', downloadUrl);
      return downloadUrl;
    } catch (e) {
      console.error('❌ Error al subir imagen de perfil:', e);
      throw new Error(`Error al subir la imagen: ${e}`);
    }
  }

  static async uploadAreaImage(uri: string): Promise<string> {
    try {
      const user = getWorkerAuthUser();
      if (!user) throw new Error('Usuario no autenticado');

      const path = `area_images/${Date.now()}_image.jpg`;
      console.log('📷 Subiendo imagen de área:', path);

      const blob = await sourceToBlobForStorage(uri, 'image/jpeg');

      const { error: upErr } = await workerSupabase.storage.from(BUCKET).upload(path, blob, {
        upsert: true,
        contentType: 'image/jpeg',
      });
      if (upErr) throw upErr;

      const { data } = workerSupabase.storage.from(BUCKET).getPublicUrl(path);
      const downloadUrl = data.publicUrl;
      console.log('🔗 URL obtenida:', downloadUrl);
      return downloadUrl;
    } catch (e) {
      console.error('❌ Error al subir imagen de área:', e);
      throw new Error(`Error al subir la imagen: ${e}`);
    }
  }

  static async deleteImage(imageUrl: string): Promise<void> {
    try {
      const path = publicUrlToPath(imageUrl);
      const { error } = await workerSupabase.storage.from(BUCKET).remove([path]);
      if (error) throw error;
      console.log('✅ Imagen eliminada:', path);
    } catch (e) {
      console.log('⚠️ Error al eliminar imagen (puede no existir):', e);
    }
  }

  static async uploadImage(uri: string, path: string): Promise<string> {
    try {
      const user = getWorkerAuthUser();
      if (!user) throw new Error('Usuario no autenticado');

      const blob = await sourceToBlobForStorage(uri);

      const { error: upErr } = await workerSupabase.storage.from(BUCKET).upload(path, blob, {
        upsert: true,
        contentType: blob.type || 'image/jpeg',
      });
      if (upErr) throw upErr;

      const { data } = workerSupabase.storage.from(BUCKET).getPublicUrl(path);
      return data.publicUrl;
    } catch (e) {
      console.error('❌ Error al subir imagen:', e);
      throw new Error(`Error al subir la imagen: ${e}`);
    }
  }
}

export default SupabaseStorageService;
