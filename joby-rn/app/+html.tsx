import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

const STAGGER = Array.from({ length: 7 }, (_, i) => `[data-entrance="${i + 1}"]{animation-delay:${(i + 1) * 40}ms}`).join('');
const CSS = `
@keyframes joby-in{from{opacity:0;transform:translateY(12px)}}
@media (prefers-reduced-motion:no-preference){[data-entrance]{animation:joby-in 240ms cubic-bezier(.23,1,.32,1) backwards}${STAGGER}}
:focus-visible{outline:2px solid #C2410C;outline-offset:2px}
input:focus-visible{outline-offset:0;border-radius:6px}
::selection{background:#FFD9BD}
`;

/**
 * Si el código no carga (por ejemplo, un error que quedó en la memoria del navegador durante una publicación),
 * lo pide de nuevo sin esa memoria y recarga una sola vez. Sin esto la pantalla se ve pero no responde.
 */
const RETRY = `addEventListener('error',function(e){var s=e.target;if(!s||s.tagName!=='SCRIPT'||!s.src)return;
try{if(sessionStorage.getItem('joby.retry')===s.src)return;sessionStorage.setItem('joby.retry',s.src)}catch(_){return}
fetch(s.src,{cache:'reload'}).then(function(r){if(r.ok)location.reload()}).catch(function(){})},true)`;

/** Documento base de la versión web (no se usa en Android ni iOS). */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="es-AR">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#FF7A22" />
        <meta name="description" content="Joby conecta a quienes necesitan un servicio con trabajadores de su zona." />
        <title>Joby</title>
        <script dangerouslySetInnerHTML={{ __html: RETRY }} />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
