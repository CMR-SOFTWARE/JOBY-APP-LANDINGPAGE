// Servicio completo de Storage - Supabase Storage

import { supabase } from '../config/supabase';
import { getAuthUser } from '../auth/session';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';

const BUCKET = 'joby';

function publicUrlToPath(imageUrl: string): string {
  const marker = `/object/public/${BUCKET}/`;
  const i = imageUrl.indexOf(marker);
  if (i >= 0) return decodeURIComponent(imageUrl.slice(i + marker.length));
  return imageUrl;
}

export interface UploadResult {
  success: boolean;
  url?: string;
  error?: string;
  fileName?: string;
  size?: number;
}

export interface ImageInfo {
  uri: string;
  name: string;
  size: number;
  type: string;
}

/// Servicio de Storage - exactamente como Flutter
export class StorageServiceFlutter {
  private static instance: StorageServiceFlutter;
  private getFileSize(fileInfo: FileSystem.FileInfo): number {
    return fileInfo.exists && 'size' in fileInfo && typeof fileInfo.size === 'number' ? fileInfo.size : 0;
  }

  static getInstance(): StorageServiceFlutter {
    if (!StorageServiceFlutter.instance) {
      StorageServiceFlutter.instance = new StorageServiceFlutter();
    }
    return StorageServiceFlutter.instance;
  }

  /// Sube una imagen a Supabase Storage
  async uploadImage(imageFile: ImageInfo): Promise<UploadResult> {
    try {
      console.log('🔤 Iniciando subida de imagen...');
      console.log('📁 Nombre:', imageFile.name);
      console.log('📏 Tamaño:', imageFile.size, 'bytes');

      const user = getAuthUser();
      if (!user) {
        throw new Error('Usuario no autenticado. Debes iniciar sesión para subir imágenes.');
      }

      const timestamp = Date.now();
      const fileName = `profile_images/${timestamp}_${imageFile.name}`;

      console.log('📂 Ruta en Storage:', fileName);

      const response = await fetch(imageFile.uri);
      const blob = await response.blob();

      console.log('📤 Iniciando upload...');

      const { error: upErr } = await supabase.storage.from(BUCKET).upload(fileName, blob, {
        upsert: true,
        contentType: imageFile.type || blob.type || 'image/jpeg',
      });
      if (upErr) throw upErr;

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(fileName);
      const downloadUrl = data.publicUrl;
      console.log('🔗 URL obtenida:', downloadUrl);

      return {
        success: true,
        url: downloadUrl,
        fileName: fileName,
        size: imageFile.size,
      };
    } catch (error: any) {
      console.error('❌ Error subiendo imagen:', error);
      return {
        success: false,
        error: `Error al subir la imagen: ${error.message}. Verifique su conexión a internet e intente nuevamente.`
      };
    }
  }

  /// Sube imagen de área
  async uploadAreaImage(imageFile: ImageInfo): Promise<UploadResult> {
    try {
      console.log('🏢 Iniciando subida de imagen de área...');
      console.log('📁 Nombre:', imageFile.name);
      console.log('📏 Tamaño:', imageFile.size, 'bytes');

      const user = getAuthUser();
      if (!user) {
        throw new Error('Usuario no autenticado. Debes iniciar sesión para subir imágenes.');
      }

      const timestamp = Date.now();
      const fileName = `area_images/${timestamp}_${imageFile.name}`;

      console.log('📂 Ruta en Storage:', fileName);

      const response = await fetch(imageFile.uri);
      const blob = await response.blob();

      const { error: upErr } = await supabase.storage.from(BUCKET).upload(fileName, blob, {
        upsert: true,
        contentType: imageFile.type || 'image/jpeg',
      });
      if (upErr) throw upErr;

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(fileName);
      const downloadUrl = data.publicUrl;
      console.log('🔗 URL de área obtenida:', downloadUrl);

      return {
        success: true,
        url: downloadUrl,
        fileName: fileName,
        size: imageFile.size,
      };
    } catch (error: any) {
      console.error('❌ Error subiendo imagen de área:', error);
      return {
        success: false,
        error: `Error al subir la imagen de área: ${error.message}`
      };
    }
  }

  /// Sube imagen desde bytes (para web)
  async uploadAreaImageBytes(imageBytes: Uint8Array, fileName: string): Promise<UploadResult> {
    try {
      console.log('🌐 Iniciando subida de imagen desde bytes (web)...');

      const user = getAuthUser();
      if (!user) {
        throw new Error('Usuario no autenticado. Debes iniciar sesión para subir imágenes.');
      }

      const timestamp = Date.now();
      const uniqueFileName = `area_images/${timestamp}_${fileName}`;

      console.log('📂 Nombre del archivo en Storage:', uniqueFileName);

      const arrayBuffer = imageBytes.buffer.slice(
        imageBytes.byteOffset,
        imageBytes.byteOffset + imageBytes.byteLength
      ) as ArrayBuffer;
      const blob = new Blob([arrayBuffer], { type: 'image/jpeg' });

      const { error: upErr } = await supabase.storage.from(BUCKET).upload(uniqueFileName, blob, {
        upsert: true,
        contentType: 'image/jpeg',
      });
      if (upErr) throw upErr;

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(uniqueFileName);
      const downloadUrl = data.publicUrl;
      console.log('🔗 URL obtenida:', downloadUrl);

      return {
        success: true,
        url: downloadUrl,
        fileName: uniqueFileName,
        size: imageBytes.length,
      };
    } catch (error: any) {
      console.error('❌ Error subiendo imagen desde bytes:', error);
      return {
        success: false,
        error: `Error al subir la imagen: ${error.message}`
      };
    }
  }

  /// Elimina una imagen de Supabase Storage
  async deleteImage(imageUrl: string): Promise<boolean> {
    try {
      console.log('🗑️ Eliminando imagen:', imageUrl);

      const path = publicUrlToPath(imageUrl);
      const { error } = await supabase.storage.from(BUCKET).remove([path]);

      if (error) throw error;
      console.log('✅ Imagen eliminada exitosamente');
      return true;
    } catch (error: any) {
      console.error('❌ Error eliminando imagen:', error);
      return false;
    }
  }

  /// Selecciona imagen de la galería - mejorado
  async pickImageFromGallery(aspect: [number, number] = [1, 1]): Promise<ImageInfo | null> {
    try {
      console.log('📱 Abriendo galería...');

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect,
        quality: 0.8,
        base64: false,
      });

      if (result.canceled) {
        console.log('❌ Selección cancelada');
        return null;
      }

      console.log('✅ Imagen seleccionada');

      // Obtener información del archivo
      const fileInfo = await FileSystem.getInfoAsync(result.assets[0].uri);
      
      return {
        uri: result.assets[0].uri,
        name: result.assets[0].fileName || `image_${Date.now()}.jpg`,
        size: this.getFileSize(fileInfo),
        type: result.assets[0].mimeType || 'image/jpeg',
      };
    } catch (error: any) {
      console.error('❌ Error seleccionando imagen:', error);
      return null;
    }
  }

  /// Toma foto con cámara - mejorado
  async takePhotoWithCamera(): Promise<ImageInfo | null> {
    try {
      console.log('📷 Abriendo cámara...');

      // Solicitar permisos
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      if (permissionResult.granted === false) {
        console.log('❌ Permiso de cámara denegado');
        return null;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: false,
      });

      if (result.canceled) {
        console.log('❌ Foto cancelada');
        return null;
      }

      console.log('✅ Foto tomada');

      // Obtener información del archivo
      const fileInfo = await FileSystem.getInfoAsync(result.assets[0].uri);
      
      return {
        uri: result.assets[0].uri,
        name: result.assets[0].fileName || `photo_${Date.now()}.jpg`,
        size: this.getFileSize(fileInfo),
        type: result.assets[0].mimeType || 'image/jpeg',
      };
    } catch (error: any) {
      console.error('❌ Error tomando foto:', error);
      return null;
    }
  }

  /// Actualiza foto de perfil - flujo completo
  async updateProfileImage(
    currentImageUrl?: string,
    source: 'camera' | 'gallery' = 'gallery'
  ): Promise<UploadResult> {
    try {
      console.log('🔄 Iniciando actualización de foto de perfil...');

      // 1. Seleccionar imagen
      const imageInfo = source === 'camera' 
        ? await this.takePhotoWithCamera()
        : await this.pickImageFromGallery();

      if (!imageInfo) {
        return {
          success: false,
          error: 'No se seleccionó ninguna imagen'
        };
      }

      // 2. Validar tamaño
      if (imageInfo.size > 5 * 1024 * 1024) { // 5MB
        return {
          success: false,
          error: 'La imagen es demasiado grande. Máximo 5MB.'
        };
      }

      // 3. Subir nueva imagen
      const uploadResult = await this.uploadImage(imageInfo);
      
      if (!uploadResult.success) {
        return uploadResult;
      }

      // 4. Eliminar imagen anterior si existe
      if (currentImageUrl && currentImageUrl !== uploadResult.url) {
        await this.deleteImage(currentImageUrl);
      }

      console.log('✅ Foto de perfil actualizada exitosamente');
      return uploadResult;
    } catch (error: any) {
      console.error('❌ Error actualizando foto de perfil:', error);
      return {
        success: false,
        error: `Error actualizando foto: ${error.message}`
      };
    }
  }

  /// Obtiene información de una imagen desde URI
  async getImageInfo(uri: string): Promise<ImageInfo | null> {
    try {
      const fileInfo = await FileSystem.getInfoAsync(uri);
      
      return {
        uri,
        name: uri.split('/').pop() || 'image.jpg',
        size: this.getFileSize(fileInfo),
        type: 'image/jpeg', // Simplificado
      };
    } catch (error) {
      console.error('❌ Error obteniendo info de imagen:', error);
      return null;
    }
  }

  /// Lista todas las imágenes en un directorio (URLs públicas)
  async listImages(directory: string): Promise<string[]> {
    try {
      console.log('📋 Listando imágenes en:', directory);

      const { data: files, error } = await supabase.storage.from(BUCKET).list(directory);
      if (error) throw error;

      const urls: string[] = [];
      for (const f of files ?? []) {
        if (!f.name || f.name.endsWith('/')) continue;
        const path = `${directory}/${f.name}`;
        const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
        urls.push(data.publicUrl);
      }

      console.log(`✅ Encontradas ${urls.length} imágenes`);
      return urls;
    } catch (error: any) {
      console.error('❌ Error listando imágenes:', error);
      return [];
    }
  }

  /// Optimiza imagen antes de subir
  async optimizeImage(imageInfo: ImageInfo, maxWidth: number = 800, quality: number = 0.8): Promise<ImageInfo> {
    try {
      console.log('🔧 Optimizando imagen...');

      // Para web, podríamos usar canvas para optimizar
      // Para mobile, expo-image-picker ya optimiza
      
      return imageInfo;
    } catch (error) {
      console.error('❌ Error optimizando imagen:', error);
      return imageInfo;
    }
  }

  /// Valida formato de imagen
  isValidImageFormat(imageInfo: ImageInfo): boolean {
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    return validTypes.includes(imageInfo.type.toLowerCase());
  }

  /// Genera thumbnail (placeholder)
  generateThumbnail(imageInfo: ImageInfo): string {
    // Para implementar thumbnails, necesitaríamos procesamiento de imágenes
    // Por ahora, retornamos el URI original
    return imageInfo.uri;
  }

  /// Limpia imágenes antiguas (mantenimiento)
  async cleanupOldImages(daysToKeep: number = 30): Promise<number> {
    try {
      console.log('🧹 Limpiando imágenes antiguas...');

      const cutoffTime = Date.now() - (daysToKeep * 24 * 60 * 60 * 1000);
      let deletedCount = 0;

      // Listar profile_images
      const profileImages = await this.listImages('profile_images');
      for (const url of profileImages) {
        try {
          // Extraer timestamp del nombre de archivo
          const fileName = url.split('/').pop() || '';
          const timestamp = parseInt(fileName.split('_')[0]);
          
          if (timestamp < cutoffTime) {
            await this.deleteImage(url);
            deletedCount++;
          }
        } catch (error) {
          console.error('Error procesando imagen:', error);
        }
      }

      console.log(`✅ Limpieza completada: ${deletedCount} imágenes eliminadas`);
      return deletedCount;
    } catch (error: any) {
      console.error('❌ Error en limpieza:', error);
      return 0;
    }
  }

  /// Obtiene estadísticas de storage
  async getStorageStats(): Promise<{
    totalImages: number;
    totalSize: number;
    byType: Record<string, number>;
  }> {
    try {
      console.log('📊 Obteniendo estadísticas de storage...');

      const profileImages = await this.listImages('profile_images');
      const areaImages = await this.listImages('area_images');

      return {
        totalImages: profileImages.length + areaImages.length,
        totalSize: 0, // Necesitaría calcular tamaño real
        byType: {
          profile_images: profileImages.length,
          area_images: areaImages.length,
        }
      };
    } catch (error: any) {
      console.error('❌ Error obteniendo estadísticas:', error);
      return {
        totalImages: 0,
        totalSize: 0,
        byType: {}
      };
    }
  }
}

export default StorageServiceFlutter.getInstance();
