import { Linking, Platform } from 'react-native';
import { SUPPORT_PHONE } from '../constants/contact';
import { WorkerModel } from '../models/WorkerModel';

export class NotificationService {
  /** Los nombres se guardan como "Apellido, Nombre". En un local se saluda a la persona, no al local. */
  private static firstName(worker: WorkerModel): string {
    const full = (worker.ownerName || worker.name || '').trim();
    return (full.split(',')[1] ?? full).trim().split(/\s+/)[0] || 'trabajador';
  }

  static normalizePhone(raw: string): string {
    const digits = (raw || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    // Sin código de país: WhatsApp exige 549 para los celulares de Argentina.
    if (digits.length <= 10) return `549${digits}`;
    return digits;
  }
  /** Abre WhatsApp con mensaje de Joby al teléfono registrado del trabajador. */
  static async sendApprovalNotification(worker: WorkerModel): Promise<boolean> {
    const firstName = this.firstName(worker);
    const message =
      `Hola ${firstName}, te escribe *Joby*.\n\n` +
      `Tu solicitud para unirte a la plataforma fue *APROBADA* ✅\n\n` +
      `Ya podés ingresar a la app con tu email y contraseña de trabajador. ` +
      `¡Bienvenido al equipo!\n\n` +
      `Consultas: ${SUPPORT_PHONE}`;
    return this._sendWhatsAppMessage(worker.phone, message);
  }

  /** Abre WhatsApp con mensaje de Joby al teléfono registrado del trabajador. */
  static async sendRejectionNotification(worker: WorkerModel, reason: string): Promise<boolean> {
    const firstName = this.firstName(worker);
    const reasonLine = reason?.trim() ? `\n\nMotivo: ${reason.trim()}` : '';
    const message =
      `Hola ${firstName}, te escribe *Joby*.\n\n` +
      `Tu solicitud para unirte a la plataforma fue *RECHAZADA*.${reasonLine}\n\n` +
      `Si tenés dudas, escribinos al ${SUPPORT_PHONE}.`;
    return this._sendWhatsAppMessage(worker.phone, message);
  }

  /** Enviar mensaje genérico por WhatsApp (abre la app con el texto precargado). */
  static async sendWhatsAppMessage(phone: string, message: string): Promise<boolean> {
    return this._sendWhatsAppMessage(phone, message);
  }

  // Abrir WhatsApp con un número
  static async openWhatsApp(phone: string): Promise<boolean> {
    const cleanPhone = this.normalizePhone(phone);
    if (!cleanPhone) return false;

    const appUrl = `whatsapp://send?phone=${cleanPhone}`;
    const webUrl = `https://wa.me/${cleanPhone}`;

    // En la web canOpenURL siempre dice que sí, y sin la app instalada no se abría nada.
    const canOpenApp = Platform.OS !== 'web' && (await Linking.canOpenURL(appUrl).catch(() => false));
    if (canOpenApp) {
      await Linking.openURL(appUrl);
      return true;
    }

    const canOpenWeb = await Linking.canOpenURL(webUrl).catch(() => false);
    if (canOpenWeb) {
      await Linking.openURL(webUrl);
      return true;
    }
    return false;
  }

  // Llamar por teléfono
  static async callPhone(phone: string): Promise<boolean> {
    const cleanPhone = this.normalizePhone(phone);
    if (!cleanPhone) return false;
    const url = `tel:${cleanPhone}`;
    const canOpen = await Linking.canOpenURL(url).catch(() => false);
    if (canOpen) {
      await Linking.openURL(url);
      return true;
    }
    return false;
  }

  private static async _sendWhatsAppMessage(phone: string, message: string): Promise<boolean> {
    const cleanPhone = this.normalizePhone(phone);
    if (!cleanPhone) return false;

    const encoded = encodeURIComponent(message);
    const appUrl = `whatsapp://send?phone=${cleanPhone}&text=${encoded}`;
    const webUrl = `https://wa.me/${cleanPhone}?text=${encoded}`;

    // En la web canOpenURL siempre dice que sí, y sin la app instalada no se abría nada.
    const canOpenApp = Platform.OS !== 'web' && (await Linking.canOpenURL(appUrl).catch(() => false));
    if (canOpenApp) {
      await Linking.openURL(appUrl);
      return true;
    }

    const canOpenWeb = await Linking.canOpenURL(webUrl).catch(() => false);
    if (canOpenWeb) {
      await Linking.openURL(webUrl);
      return true;
    }
    return false;
  }
}

export default NotificationService;
