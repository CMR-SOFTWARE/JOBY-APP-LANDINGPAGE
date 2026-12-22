/** Edad mínima para tener cuenta en Joby. Se informa también en Seguridad infantil y en Play Console. */
export const MIN_AGE = 18;

/** Agrega las barras mientras se escribe: el teclado numérico no las tiene. */
export function formatBirthDate(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

export function parseBirthDate(value: string): Date | null {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [day, month, year] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  const exists = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return exists ? date : null;
}

export function ageOn(birthDate: Date, today = new Date()): number {
  const hadBirthday =
    today.getMonth() > birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() && today.getDate() >= birthDate.getDate());
  return today.getFullYear() - birthDate.getFullYear() - (hadBirthday ? 0 : 1);
}

/** Mensaje para mostrar, o null si la persona puede registrarse. */
export function birthDateError(value: string, today = new Date()): string | null {
  if (!value.trim()) return 'Ingresá tu fecha de nacimiento';
  const date = parseBirthDate(value);
  const age = date ? ageOn(date, today) : -1;
  if (age < 0 || age > 120) return 'Revisá la fecha de nacimiento: tiene que ser DD/MM/AAAA';
  return age < MIN_AGE ? `Tenés que ser mayor de ${MIN_AGE} años para registrarte` : null;
}
