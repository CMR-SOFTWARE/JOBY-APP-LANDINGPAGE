/**
 * Dirección que se puede mostrar para una imagen guardada en la base.
 * - Google Drive: el enlace "compartir" abre una página; se pide la imagen directa.
 * - Firebase Storage: el proyecto viejo ya no existe (404), así que no se pide nada.
 */
export function displayImageUrl(url: string | null | undefined, width = 400): string {
  if (!url) return '';
  if (url.includes('firebasestorage.googleapis.com')) return '';
  if (url.includes('drive.google.com')) {
    const id = url.match(/\/d\/([\w-]+)/)?.[1] ?? url.match(/[?&]id=([\w-]+)/)?.[1];
    if (id) return `https://lh3.googleusercontent.com/d/${id}=w${width}`;
  }
  return url;
}
