import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import { Icon } from './ui/Icon';
import { supabase } from '../config/supabase';
import { PRIVACY_POLICY_URL } from '../constants/locationDisclosure';
import { activatePremiumWithGooglePlay } from '../services/playBillingService';

export type PremiumPlanId = 'mensual' | 'semestral' | 'anual';

const PLANES: {
  id: PremiumPlanId;
  nombre: string;
  precio: number;
  label: string;
  ahorro: string | null;
  dias: number;
}[] = [
  { id: 'mensual', nombre: 'Mensual', precio: 3500, label: '$3.500', ahorro: null, dias: 30 },
  { id: 'semestral', nombre: 'Semestral', precio: 18000, label: '$18.000', ahorro: '14% off', dias: 180 },
  { id: 'anual', nombre: 'Anual', precio: 30000, label: '$30.000', ahorro: '28% off', dias: 365 },
];

export interface SeccionPremiumProps {
  workerId: string;
  esPro: boolean;
  proPlan?: string | null;
  proVenceEl?: Date | null;
  onActualizar: () => void;
}

function BeneficioRow({ texto }: { texto: string }) {
  return (
    <View style={s.benefRow}>
      <Icon name="check-circle" size={18} color="#15803D" style={s.benefCheck} />
      <Text style={s.benefText}>{texto}</Text>
    </View>
  );
}

export default function SeccionPremium({
  workerId,
  esPro,
  proPlan,
  proVenceEl,
  onActualizar,
}: SeccionPremiumProps) {
  const [planSel, setPlanSel] = useState<PremiumPlanId>('semestral');
  const [pagando, setPagando] = useState(false);

  const vigente =
    esPro && proVenceEl != null && !Number.isNaN(proVenceEl.getTime()) && proVenceEl > new Date();

  const handleGestionar = () => {
    void Linking.openURL(PRIVACY_POLICY_URL).catch(() => {});
  };

  const handleActivar = async () => {
    setPagando(true);
    try {
      if (Platform.OS === 'android') {
        await activatePremiumWithGooglePlay(planSel, workerId);
        Alert.alert(
          'Joby Premium',
          'Suscripción activada desde Google Play. Tu perfil mostrará la insignia verificada mientras esté vigente.'
        );
        onActualizar();
        return;
      }

      const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string; vence?: string }>(
        'activar-pro',
        { body: { plan: planSel, workerId } }
      );
      if (error) {
        const msg =
          error.message?.includes('Failed to fetch') || error.message?.includes('Network')
            ? 'No se pudo contactar al servidor. ¿Está desplegada la función activar-pro?'
            : error.message;
        Alert.alert('Premium', msg || 'No se pudo procesar la solicitud.');
        return;
      }
      if (data && typeof data === 'object' && 'error' in data && data.error) {
        Alert.alert('Premium', String(data.error));
        return;
      }
      Alert.alert(
        'Joby Premium',
        'Plan activado. Tu perfil mostrará la insignia verificada mientras la suscripción esté vigente.'
      );
      onActualizar();
    } catch (e: unknown) {
      const raw = e instanceof Error ? e.message : 'Error desconocido';
      // Error técnico de configuración — no mostrar detalles internos al usuario
      const msg =
        raw.includes('EXPO_PUBLIC_PREMIUM_SKU') ||
        raw.includes('No se encontró la suscripción') ||
        raw.includes('no está disponible aún en Google Play')
          ? 'La suscripción no está disponible aún en Google Play. Probá más tarde o contactá a soporte.'
          : raw;
      Alert.alert('Premium', msg);
    } finally {
      setPagando(false);
    }
  };

  if (vigente) {
    const vence = proVenceEl!.toLocaleDateString('es-AR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    return (
      <View style={s.cardActivo}>
        <View style={s.headerActivo}>
          <View>
            <Text style={s.tituloActivo}><Icon name="star" size={18} color="#F59E0B" /> Joby Premium activo</Text>
            <Text style={s.subActivo}>
              Plan {proPlan || '—'} · vence {vence}
            </Text>
          </View>
          <View style={s.badgeActivo}>
            <Text style={s.badgeActivoText}>Activo</Text>
          </View>
        </View>

        <View style={s.benefBlock}>
          <Text style={s.secTitle}>Tu beneficio</Text>
          <BeneficioRow texto="Insignia verificado visible en tu perfil para clientes" />
          <Text style={s.explicaActivo}>
            Mientras Premium esté vigente, los clientes ven que tu cuenta está verificada. Si no renovás, la
            insignia deja de mostrarse.
          </Text>

          <TouchableOpacity style={s.btnSecundario} onPress={handleGestionar}>
            <Text style={s.btnSecundarioText}>Política y datos</Text>
          </TouchableOpacity>
          <Text style={s.venceTxt}>Próxima renovación: {vence}</Text>
        </View>
      </View>
    );
  }

  const planActual = PLANES.find((p) => p.id === planSel)!;

  return (
    <View style={s.bannerFree}>
      <View style={s.bannerTop}>
        <View>
          <Text style={s.tituloBanner}><Icon name="star" size={18} color="#F59E0B" /> Activá Joby Premium</Text>
          <Text style={s.subBanner}>Obtené la insignia verificado en tu perfil público</Text>
        </View>
        <View style={s.badgeNuevo}>
          <Text style={s.badgeNuevoText}>Nuevo</Text>
        </View>
      </View>

      <View style={s.planesRow}>
        {PLANES.map((p) => (
          <TouchableOpacity
            key={p.id}
            onPress={() => setPlanSel(p.id)}
            style={[s.planCard, planSel === p.id && s.planCardSel]}
            activeOpacity={0.85}
          >
            <Text style={s.planNombre}>{p.nombre}</Text>
            <Text style={s.planPrecio}>{p.label}</Text>
            {p.ahorro ? (
              <View style={s.planAhorroWrap}>
                <Text style={s.planAhorro}>{p.ahorro}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        ))}
      </View>

      <View style={s.featsRow}>
        <View style={s.featChip}>
          <Icon name="check-decagram" size={18} color="#C2410C" style={s.featCheck} />
          <Text style={s.featChipText}>Insignia verificado en el perfil</Text>
        </View>
      </View>

      <TouchableOpacity
        style={[s.btnActivar, pagando && s.btnActivarDisabled]}
        onPress={handleActivar}
        disabled={pagando}
        activeOpacity={0.9}
      >
        {pagando ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={s.btnActivarText}>Activar por {planActual.label}</Text>
        )}
      </TouchableOpacity>

      <Text style={s.legalHint}>
        En Android el pago se hace con Google Play. Si no podés suscribirte, puede que el plan aún no esté
        publicado en la tienda; probá más tarde.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  bannerFree: {
    backgroundColor: '#FFF7F0',
    borderWidth: 1.5,
    borderColor: '#FED7AA',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    marginBottom: 12,
  },
  bannerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  tituloBanner: { fontSize: 16, fontWeight: '700', color: '#9A3412' },
  subBanner: { fontSize: 12, color: '#C2410C', marginTop: 4 },
  badgeNuevo: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeNuevoText: { color: '#92400E', fontSize: 10, fontWeight: '600' },
  planesRow: { flexDirection: 'row', gap: 8 },
  planCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#FED7AA',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  planCardSel: { borderWidth: 2, borderColor: '#F97316' },
  planNombre: { fontSize: 11, fontWeight: '600', color: '#111827' },
  planPrecio: { fontSize: 13, fontWeight: '700', color: '#9A3412', marginTop: 4 },
  planAhorroWrap: { marginTop: 4 },
  planAhorro: {
    backgroundColor: '#FEF3C7',
    color: '#92400E',
    fontSize: 9,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  featsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  featChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#FED7AA',
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  featCheck: { marginRight: 2 },
  featChipText: { fontSize: 11, color: '#9A3412' },
  btnActivar: {
    backgroundColor: '#F97316',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnActivarDisabled: { opacity: 0.75 },
  btnActivarText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  legalHint: { fontSize: 10, color: '#78716C', lineHeight: 14 },

  cardActivo: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
  },
  headerActivo: {
    backgroundColor: '#F97316',
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tituloActivo: { color: '#fff', fontSize: 16, fontWeight: '700' },
  subActivo: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 4 },
  badgeActivo: {
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeActivoText: { color: '#C2410C', fontSize: 11, fontWeight: '700' },
  benefBlock: { paddingHorizontal: 16, paddingVertical: 12 },
  explicaActivo: {
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 18,
    marginTop: 8,
    marginBottom: 4,
  },
  secTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  benefRow: { flexDirection: 'row', gap: 8, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#F3F4F6' },
  benefCheck: { width: 20 },
  benefText: { flex: 1, fontSize: 13, color: '#374151' },
  btnSecundario: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  btnSecundarioText: { fontSize: 13, color: '#6B7280', fontWeight: '600' },
  venceTxt: { fontSize: 11, color: '#9CA3AF', textAlign: 'center', marginTop: 8 },
});
