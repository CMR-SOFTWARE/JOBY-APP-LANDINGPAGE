import { SAFETY_EMAIL } from '../constants/childSafety';

/** Mensaje para cuentas bloqueadas por administración, o null si el error es otro. */
export function disabledAccountMessage(error: unknown): string | null {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  return code === 'user_banned' || /user is banned/i.test(message ?? '')
    ? `Tu cuenta está deshabilitada. Si es un error, escribinos a ${SAFETY_EMAIL}.`
    : null;
}
