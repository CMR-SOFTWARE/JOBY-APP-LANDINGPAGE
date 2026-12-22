import { workerSupabase } from '../config/supabase';
import { getWorkerAuthUser } from '../auth/workerSession';
import { imageForUpload } from '../utils/imageUriForUpload';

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

      const { body, contentType } = await imageForUpload(source, opts?.contentType);
      const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
      const path = `profile_images/${user.id}_${Date.now()}.${ext}`;

      console.log('📷 Subiendo imagen de perfil:', path);

      const { error: upErr } = await workerSupabase.storage.from(BUCKET).upload(path, body, {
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

      const { body, contentType } = await imageForUpload(uri, 'image/jpeg');

      const { error: upErr } = await workerSupabase.storage.from(BUCKET).upload(path, body, {
        upsert: true,
        contentType,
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

      const { body, contentType } = await imageForUpload(uri);

      const { error: upErr } = await workerSupabase.storage.from(BUCKET).upload(path, body, {
        upsert: true,
        contentType,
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
