/** Código para filas nuevas en tablas cuyo `id` es texto y no tiene valor por defecto. */
export const newId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
