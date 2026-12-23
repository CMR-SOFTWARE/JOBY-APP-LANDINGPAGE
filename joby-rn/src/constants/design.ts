import { Easing } from 'react-native-reanimated';

/**
 * Base visual de Joby. El naranja claro es solo decorativo: sobre él, o usado como letra, no se lee bien.
 * Para botones, textos y enlaces va `action`, que cumple el contraste mínimo de 4,5 con blanco.
 */
export const C = {
  brand: '#FF7A22',
  action: '#C2410C',
  tint: '#FFF1E7',
  tintStrong: '#FFE0CB',
  ink: '#1C1410',
  text: '#2B221D',
  muted: '#6B625C',
  faint: '#8A817B',
  line: '#EAE5E1',
  field: '#F6F3F1',
  background: '#F8F6F4',
  surface: '#FFFFFF',
  success: '#047857',
  successTint: '#E3F6EC',
  danger: '#B91C1C',
  dangerTint: '#FDECEC',
  star: '#F59E0B',
} as const;

export const GRADIENT = {
  header: ['#DE5412', '#B93A0A'] as const,
  button: ['#CF4410', '#B93A0A'] as const,
  dark: ['#33221A', '#1C1410'] as const,
};
export const GRADIENT_DIRECTION = { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } };

export const RADIUS = { control: 16, card: 20, sheet: 28 } as const;

export const SHADOW = {
  card: { boxShadow: '0 1px 2px rgba(28,20,16,0.05), 0 6px 20px rgba(28,20,16,0.06)' },
  floating: { boxShadow: '0 2px 6px rgba(28,20,16,0.08), 0 14px 36px rgba(28,20,16,0.16)' },
} as const;

/** Montserrat, la misma de la landing. Solo para títulos; el resto usa la letra del sistema. */
export const FONT = { bold: 'Montserrat-Bold', extraBold: 'Montserrat-ExtraBold' } as const;

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
export const EASE_SHEET = Easing.bezier(0.32, 0.72, 0, 1);
export const SPRING_SHEET = { duration: 300, dampingRatio: 0.8 } as const;

/** Desde este ancho la pantalla se trata como computadora. */
export const WIDE = 768;
