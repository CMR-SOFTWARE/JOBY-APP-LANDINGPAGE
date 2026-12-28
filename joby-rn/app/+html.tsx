import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

const STAGGER = Array.from({ length: 7 }, (_, i) => `[data-entrance="${i + 1}"]{animation-delay:${(i + 1) * 40}ms}`).join('');
const CSS = `
@keyframes joby-in{from{opacity:0;transform:translateY(12px)}}
@keyframes joby-right{from{opacity:0;transform:translateX(36px)}}
@keyframes joby-left{from{opacity:0;transform:translateX(-36px)}}
@view-transition{navigation:auto}
@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}
@media (prefers-reduced-motion:no-preference){[data-entrance]{animation:joby-in 240ms cubic-bezier(.23,1,.32,1) backwards}${STAGGER}[data-from=right]{animation-name:joby-right}[data-from=left]{animation-name:joby-left}}
:focus-visible{outline:2px solid #C2410C;outline-offset:2px}
input:focus-visible{outline-offset:0;border-radius:6px}
input:-webkit-autofill,input:-webkit-autofill:hover,input:-webkit-autofill:focus{-webkit-text-fill-color:#1C1410;-webkit-background-clip:text;transition:background-color 600000s}
::selection{background:#FFD9BD}
@media (hover:hover) and (pointer:fine){[role=button],[role=tab],[role=link]{transition:filter 150ms ease}[role=button]:not([aria-disabled=true]):hover{filter:brightness(.96)}}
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
        <meta name="theme-color" content="#DE5412" />
        <meta name="description" content="Joby conecta a quienes necesitan un servicio con trabajadores de su zona." />
        <script dangerouslySetInnerHTML={{ __html: RETRY }} />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
