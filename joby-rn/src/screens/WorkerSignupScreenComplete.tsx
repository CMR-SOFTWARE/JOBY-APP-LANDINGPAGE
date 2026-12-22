import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  StatusBar,
  Dimensions,
  ScrollView,
  Alert,
  ActivityIndicator,
  Image as RNImage,
} from 'react-native';
import { useRouter } from 'expo-router';
import { COLORS } from '../utils/constants';
import { BackButton } from '../components/ui/BackButton';
import { HelpButton } from '../components/ui/HelpButton';

const { width } = Dimensions.get('window');

interface FormData {
  category: 'Particular' | 'Local';
  lastName: string;
  firstName: string;
  businessName: string;
  email: string;
  password: string;
  confirmPassword: string;
  phone: string;
  document: string; // CUIL o CUIT
  description: string;
  location: string;
  selectedAreas: string[];
}

const WorkerSignupScreenComplete: React.FC = () => {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedImage, setSelectedImage] = useState<any>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [formData, setFormData] = useState<FormData>({
    category: 'Particular',
    lastName: '',
    firstName: '',
    businessName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    document: '',
    description: '',
    location: 'No configurada',
    selectedAreas: [],
  });

  const areas = [
    'Abogacía', 'Administración', 'Albañilería', 'Aire acondicionado',
    'Amoblamientos', 'Arquitectura', 'Arte', 'Automotriz',
    'Electricidad', 'Fontanería', 'Jardinería', 'Limpieza',
    'Pintura', 'Plomería', 'Refrigeración', 'Seguridad'
  ];


  const pickImage = async () => {
    // Placeholder para selección de imagen
    Alert.alert('Imagen', 'Función de selección de imagen no implementada aún');
  };

  const toggleArea = (area: string) => {
    setFormData(prev => ({
      ...prev,
      selectedAreas: prev.selectedAreas.includes(area)
        ? prev.selectedAreas.filter(a => a !== area)
        : [...prev.selectedAreas, area]
    }));
  };

  const validateForm = () => {
    if (formData.category === 'Particular') {
      if (!formData.lastName || !formData.firstName) {
        Alert.alert('Error', 'Debe ingresar nombre y apellido');
        return false;
      }
    } else {
      if (!formData.businessName) {
        Alert.alert('Error', 'Debe ingresar el nombre del local');
        return false;
      }
    }

    if (!formData.email || !formData.email.includes('@')) {
      Alert.alert('Error', 'Debe ingresar un email válido');
      return false;
    }

    if (!formData.password || formData.password.length < 6) {
      Alert.alert('Error', 'La contraseña debe tener al menos 6 caracteres');
      return false;
    }

    if (formData.password !== formData.confirmPassword) {
      Alert.alert('Error', 'Las contraseñas no coinciden');
      return false;
    }

    if (!formData.phone || formData.phone.length < 8) {
      Alert.alert('Error', 'Debe ingresar un teléfono válido');
      return false;
    }

    if (!formData.document) {
      Alert.alert('Error', `Debe ingresar su ${formData.category === 'Particular' ? 'CUIL' : 'CUIT'}`);
      return false;
    }

    if (!formData.description || formData.description.length < 20) {
      Alert.alert('Error', 'La descripción debe tener al menos 20 caracteres');
      return false;
    }

    if (formData.selectedAreas.length === 0) {
      Alert.alert('Error', 'Debe seleccionar al menos un área de trabajo');
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      // Simulación de envío - en producción: Edge Function + Supabase
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      Alert.alert(
        '¡Solicitud Enviada!',
        'Su solicitud de registro ha sido recibida y está siendo revisada. Le notificaremos cuando sea aprobada.',
        [
          {
            text: 'OK',
            onPress: () => router.back()
          }
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'Ocurrió un error al enviar la solicitud');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent={true} />
      
      <View style={styles.header}>
        <BackButton />
        <Text style={styles.headerTitle}>Registro de Trabajador</Text>
        <HelpButton tone="brand" />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.logoContainer}>
          <RNImage 
            source={require('../../assets/images/logo-transparent.png')} 
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>
        
        <Text style={styles.subtitle}>
          Complete sus datos para solicitar el registro como trabajador
        </Text>

        {/* Categoría */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Categoría</Text>
          <View style={styles.categoryButtons}>
            <TouchableOpacity
              style={[styles.categoryButton, formData.category === 'Particular' && styles.categoryButtonSelected]}
              onPress={() => setFormData(prev => ({ ...prev, category: 'Particular' }))}
            >
              <Text style={[styles.categoryButtonText, formData.category === 'Particular' && styles.categoryButtonTextSelected]}>
                Particular
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.categoryButton, formData.category === 'Local' && styles.categoryButtonSelected]}
              onPress={() => setFormData(prev => ({ ...prev, category: 'Local' }))}
            >
              <Text style={[styles.categoryButtonText, formData.category === 'Local' && styles.categoryButtonTextSelected]}>
                Local
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Campos dinámicos según categoría */}
        {formData.category === 'Particular' ? (
          <>
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Apellido</Text>
              <TextInput
                style={styles.input}
                value={formData.lastName}
                onChangeText={(text) => setFormData(prev => ({ ...prev, lastName: text }))}
                placeholder="Ingrese su apellido"
              />
            </View>
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Nombre</Text>
              <TextInput
                style={styles.input}
                value={formData.firstName}
                onChangeText={(text) => setFormData(prev => ({ ...prev, firstName: text }))}
                placeholder="Ingrese su nombre"
              />
            </View>
          </>
        ) : (
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Nombre del local</Text>
            <TextInput
              style={styles.input}
              value={formData.businessName}
              onChangeText={(text) => setFormData(prev => ({ ...prev, businessName: text }))}
              placeholder="Ingrese el nombre del local"
            />
          </View>
        )}

        {/* Documento (CUIL/CUIT) */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{formData.category === 'Particular' ? 'CUIL' : 'CUIT'}</Text>
          <TextInput
            style={styles.input}
            value={formData.document}
            onChangeText={(text) => setFormData(prev => ({ ...prev, document: text }))}
            placeholder={`Ingrese su ${formData.category === 'Particular' ? 'CUIL' : 'CUIT'}`}
            keyboardType="numeric"
          />
        </View>

        {/* Email */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Correo electrónico</Text>
          <TextInput
            style={styles.input}
            value={formData.email}
            onChangeText={(text) => setFormData(prev => ({ ...prev, email: text }))}
            placeholder="Ingrese su correo electrónico"
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>

        {/* Contraseña */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Contraseña</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              value={formData.password}
              onChangeText={(text) => setFormData(prev => ({ ...prev, password: text }))}
              placeholder="Ingrese su contraseña"
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeButton}>
              <Text style={styles.eyeIcon}>{showPassword ? '👁️' : '🙈'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Confirmar Contraseña */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Confirmar contraseña</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              value={formData.confirmPassword}
              onChangeText={(text) => setFormData(prev => ({ ...prev, confirmPassword: text }))}
              placeholder="Confirme su contraseña"
              secureTextEntry={!showConfirmPassword}
            />
            <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeButton}>
              <Text style={styles.eyeIcon}>{showConfirmPassword ? '👁️' : '🙈'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Teléfono */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Teléfono</Text>
          <TextInput
            style={styles.input}
            value={formData.phone}
            onChangeText={(text) => setFormData(prev => ({ ...prev, phone: text }))}
            placeholder="Ingrese su teléfono"
            keyboardType="phone-pad"
          />
        </View>

        {/* Foto de perfil */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Imagen de perfil</Text>
          <TouchableOpacity style={styles.imagePicker} onPress={pickImage}>
            {selectedImage ? (
              <RNImage source={{ uri: selectedImage.uri }} style={styles.selectedImage} />
            ) : (
              <View style={styles.imagePlaceholder}>
                <Text style={styles.imagePlaceholderText}>📷 Seleccionar imagen</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Descripción */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Descripción de sus servicios</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={formData.description}
            onChangeText={(text) => setFormData(prev => ({ ...prev, description: text }))}
            placeholder="Describa los servicios que ofrece..."
            multiline
            numberOfLines={4}
          />
        </View>

        {/* Ubicación */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Ubicación</Text>
          <View style={styles.locationContainer}>
            <Text style={styles.locationText}>{formData.location}</Text>
            <TouchableOpacity style={styles.locationButton}>
              <Text style={styles.locationButtonText}>📍 Detectar mi ubicación</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Áreas de trabajo */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>Áreas de trabajo</Text>
          <View style={styles.areasContainer}>
            {areas.map((area) => (
              <TouchableOpacity
                key={area}
                style={[
                  styles.areaChip,
                  formData.selectedAreas.includes(area) && styles.areaChipSelected
                ]}
                onPress={() => toggleArea(area)}
              >
                <Text style={[
                  styles.areaChipText,
                  formData.selectedAreas.includes(area) && styles.areaChipTextSelected
                ]}>
                  {area}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {formData.selectedAreas.length === 0 && (
            <Text style={styles.errorText}>Debe seleccionar al menos un área</Text>
          )}
        </View>

        {/* Botón de envío */}
        <TouchableOpacity
          style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FF7A22" />
          ) : (
            <Text style={styles.submitButtonText}>Enviar solicitud</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 20,
    backgroundColor: COLORS.primary,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoImage: {
    width: 180,
    height: 90,
  },
  subtitle: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 30,
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
  },
  eyeButton: {
    paddingHorizontal: 15,
  },
  eyeIcon: {
    fontSize: 20,
  },
  categoryButtons: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  categoryButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 24,
  },
  categoryButtonSelected: {
    backgroundColor: COLORS.primary,
  },
  categoryButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#6B7280',
  },
  categoryButtonTextSelected: {
    color: '#FFFFFF',
  },
  imagePicker: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  selectedImage: {
    width: 150,
    height: 150,
    borderRadius: 24,
  },
  imagePlaceholder: {
    width: 150,
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#D1D5DB',
    borderStyle: 'dashed',
    borderRadius: 24,
  },
  imagePlaceholderText: {
    fontSize: 16,
    color: '#6B7280',
  },
  locationContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  locationText: {
    fontSize: 14,
    color: '#1F2937',
    marginBottom: 10,
  },
  locationButton: {
    alignSelf: 'flex-start',
  },
  locationButtonText: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '500',
  },
  areasContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  areaChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 1,
  },
  areaChipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  areaChipText: {
    fontSize: 14,
    color: '#1F2937',
  },
  areaChipTextSelected: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  errorText: {
    fontSize: 12,
    color: '#EF4444',
    marginTop: 5,
  },
  submitButton: {
    backgroundColor: '#FF7A22',
    borderRadius: 24,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 30,
    marginBottom: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});

export default WorkerSignupScreenComplete;
