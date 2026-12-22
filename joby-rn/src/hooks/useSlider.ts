import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { Platform, type ScrollView } from 'react-native';

const SLIDE_MS = 500;
const DRAG_THRESHOLD = 6;
const isWeb = Platform.OS === 'web';
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

type Options = { step: number; count: number; onHold: (held: boolean) => void };

/**
 * Desliza un ScrollView horizontal de a una tarjeta y, en web, permite arrastrarlo con el mouse.
 * En web la animación es propia: el desplazamiento suave del navegador salta de golpe si el sistema
 * tiene las animaciones apagadas.
 */
export function useSlider(ref: RefObject<ScrollView | null>, { step, count, onHold }: Options) {
  const frame = useRef(0);
  const node = useCallback(() => (ref.current?.getScrollableNode() as HTMLElement | undefined) ?? null, [ref]);

  const slideTo = useCallback(
    (index: number) => {
      const x = Math.max(0, Math.min(index, count - 1)) * step;
      if (!isWeb) return ref.current?.scrollTo({ x, animated: true });
      const el = node();
      if (!el) return;
      cancelAnimationFrame(frame.current);
      const from = el.scrollLeft;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / SLIDE_MS));
        el.scrollLeft = from + (x - from) * easeOut(t);
        if (t < 1) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [count, node, ref, step]
  );

  useEffect(() => {
    const el = isWeb ? node() : null;
    if (!el) return;
    let startX = 0;
    let startScroll = 0;
    let dragged = false;

    const move = (e: MouseEvent) => {
      const dx = e.clientX - startX;
      if (Math.abs(dx) > DRAG_THRESHOLD) dragged = true;
      if (dragged) el.scrollLeft = startScroll - dx;
    };
    const release = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    const up = (e: MouseEvent) => {
      release();
      onHold(false);
      if (!dragged) return;
      const base = Math.round(startScroll / step);
      const dx = startX - e.clientX;
      // Alcanza con arrastrar un poco para pasar de anuncio.
      slideTo(Math.abs(dx) > step / 2 ? base + Math.round(dx / step) : base + Math.sign(dx));
    };
    const down = (e: MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault(); // evita que el navegador arrastre la imagen
      cancelAnimationFrame(frame.current);
      startX = e.clientX;
      startScroll = el.scrollLeft;
      dragged = false;
      onHold(true);
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    };
    // Soltar después de arrastrar no tiene que abrir el anuncio.
    const click = (e: MouseEvent) => {
      if (!dragged) return;
      dragged = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const stop = () => cancelAnimationFrame(frame.current);

    el.addEventListener('mousedown', down);
    el.addEventListener('click', click, true);
    el.addEventListener('touchstart', stop, { passive: true });
    el.addEventListener('wheel', stop, { passive: true });
    return () => {
      stop();
      release();
      el.removeEventListener('mousedown', down);
      el.removeEventListener('click', click, true);
      el.removeEventListener('touchstart', stop);
      el.removeEventListener('wheel', stop);
    };
  }, [count, node, onHold, slideTo, step]);

  return slideTo;
}
