/**
 * Rubros sin categoría propia en Google: se buscan por palabra.
 * La clave es el nombre del rubro en minúsculas y sin tildes. Vive acá para poder
 * corregir una palabra publicando la función, sin sacar una versión nueva de la app.
 */
const KEYWORDS: Record<string, string> = {
  metalurgica: 'metalúrgica',
  volquetes: 'alquiler de volquetes',
  gestoria: 'gestoría del automotor',
  bordados: 'bordados',
  aberturas: 'aberturas de aluminio',
  fumigacion: 'fumigaciones control de plagas',
  'construccion en seco': 'durlock construcción en seco',
  herrajes: 'herrajes',
  'reparacion de techos': 'reparación de techos',
  construccion: 'empresa constructora',
  limpieza: 'servicio de limpieza',
  'seguridad e higiene': 'seguridad e higiene laboral',
  vidrios: 'vidriería',
  arte: 'taller de arte',
  buloneria: 'bulonería',
  programacion: 'desarrollo de software',
  calefaccion: 'calefacción',
  iluminacion: 'casa de iluminación',
  rodamientos: 'rodamientos',
  pisos: 'pisos y revestimientos',
  arenados: 'arenado',
  'impresion 3d': 'impresión 3D',
  albanileria: 'albañil',
  administracion: 'administración de consorcios',
  'diseno grafico': 'diseño gráfico',
  'marketing digital': 'agencia de marketing',
  motociclismo: 'taller de motos',
  transporte: 'transporte de cargas',
  herreria: 'herrería',
  tapiceria: 'tapicería',
  'grafica comercial': 'imprenta gráfica',
  zingueria: 'zinguería',
  'servicios industriales': 'servicios industriales',
  'grabado y corte laser': 'corte láser',
  informatica: 'reparación de computadoras',
  arquitectura: 'estudio de arquitectura',
  'servicio tecnico': 'servicio técnico',
  carpinteria: 'carpintería',
  'seguridad electronica': 'alarmas y cámaras de seguridad',
  'cuidado y asistencia personal': 'cuidado de adultos mayores',
  'sonido e iluminacion': 'sonido e iluminación para eventos',
  decoracion: 'decoración',
  serigrafia: 'serigrafía',
  jardineria: 'jardinería',
  'servicios navales': 'taller naval',
  'creacion de contenido': 'productora audiovisual',
  pintura: 'pinturería',
  'aire acondicionado': 'aire acondicionado',
  forrajeria: 'forrajería',
};

export function keywordFor(area: unknown): string | null {
  if (typeof area !== 'string' || area.length > 80) return null;
  const name = area.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return Object.hasOwn(KEYWORDS, name) ? KEYWORDS[name] : null;
}
