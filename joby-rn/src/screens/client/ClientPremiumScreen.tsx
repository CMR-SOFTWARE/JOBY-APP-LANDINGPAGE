import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
} from 'react-native';
import { Icon } from '../../components/ui/Icon';
import { BackButton } from '../../components/ui/BackButton';

const ClientPremiumScreen: React.FC = () => {
  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <BackButton tone="light" fallback="/client/home" />
        <Text style={styles.headerTitle}>Planes</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Potenciá tu negocio</Text>
        <Text style={styles.subtitle}>Elegí el plan que mejor se adapte a tus necesidades</Text>

        <View style={styles.benefitsRow}>
          <View style={styles.benefitCard}>
            <Icon name="trending-up" size={28} color="#C2410C" style={styles.benefitIcon} />
            <Text style={styles.benefitText}>Más trabajos</Text>
          </View>
          <View style={styles.benefitCard}>
            <Icon name="eye-outline" size={28} color="#C2410C" style={styles.benefitIcon} />
            <Text style={styles.benefitText}>Mayor visibilidad</Text>
          </View>
          <View style={styles.benefitCard}>
            <Icon name="shield-check-outline" size={28} color="#C2410C" style={styles.benefitIcon} />
            <Text style={styles.benefitText}>Más confianza</Text>
          </View>
        </View>

        <View style={styles.planCard}>
          <View style={styles.planHeaderRow}>
            <View style={styles.planIconWrap}>
              <Icon name="star-outline" size={24} color="#475569" />
            </View>
            <View>
              <Text style={styles.planName}>Gratis</Text>
              <Text style={styles.planPrice}>$0</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.disabledPlanButton} disabled>
            <Text style={styles.disabledPlanButtonText}>Planes premium próximamente</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E5E7EB',
  },
  header: {
    height: 56,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'left',
    marginLeft: 10,
    fontSize: 26,
    fontWeight: '600',
    color: '#111827',
  },
  headerSpacer: { width: 44 },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 28,
  },
  title: {
    fontSize: 42,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 20,
    color: '#374151',
    textAlign: 'center',
    marginBottom: 18,
  },
  benefitsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 8,
  },
  benefitCard: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  benefitIcon: {
    marginBottom: 6,
  },
  benefitText: {
    fontSize: 12,
    color: '#1F2937',
    textAlign: 'center',
  },
  planCard: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 14,
    padding: 16,
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  planIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EEF2F7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  planName: {
    fontSize: 34,
    fontWeight: '700',
    color: '#111827',
  },
  planPrice: {
    fontSize: 44,
    color: '#111827',
  },
  disabledPlanButton: {
    marginTop: 10,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledPlanButtonText: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '600',
  },
});

export default ClientPremiumScreen;
