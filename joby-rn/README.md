# Joby - React Native + Expo

Versión React Native de la aplicación Joby migrada desde Flutter. Conecta clientes con trabajadores cercanos de manera rápida y segura.

## 🚀 Características

- ✅ **Autenticación Firebase**: Login y registro de usuarios y trabajadores
- ✅ **Geolocalización en tiempo real**: Tracking con expo-location
- ✅ **Mapas interactivos**: Visualización de trabajadores cercanos
- ✅ **Formularios avanzados**: Validación con react-hook-form
- ✅ **Almacenamiento local**: MMKV para datos offline
- ✅ **Anuncios integrados**: Google Mobile Ads
- ✅ **Navegación fluida**: Expo Router con file-based routing

## 📱 Stack Tecnológico

- **Framework**: React Native + Expo
- **Lenguaje**: TypeScript
- **Navegación**: Expo Router
- **Base de Datos**: Firebase Firestore
- **Autenticación**: Firebase Auth
- **Almacenamiento**: Firebase Storage + MMKV
- **Geolocalización**: expo-location
- **Mapas**: react-native-maps
- **Formularios**: react-hook-form
- **Anuncios**: react-native-google-mobile-ads

## 🛠️ Configuración del Proyecto

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar Firebase

1. Descarga el archivo `google-services.json` desde la consola Firebase
2. Colócalo en la raíz del proyecto
3. Actualiza la configuración en `src/config/firebase.ts`

### 3. Configurar Google Maps

1. Obtén una API key de Google Cloud Console
2. Actualiza el campo `apiKey` en `app.json` en la sección `android.config.googleMaps`

### 4. Configurar Anuncios (Opcional)

1. Crea unidades de anuncios en AdMob
2. Actualiza los IDs en `src/services/adsService.ts`

## 🚀 Ejecutar la Aplicación

```bash
# Iniciar servidor de desarrollo
npm start

# Ejecutar en Android
npm run android

# Ejecutar en iOS
npm run ios
```

## 📁 Estructura del Proyecto

```
joby-rn/
├── app/                    # Rutas de la aplicación (Expo Router)
│   ├── (auth)/            # Rutas de autenticación
│   ├── (user)/            # Rutas de usuarios
│   ├── (worker)/          # Rutas de trabajadores
│   └── (admin)/           # Rutas de administradores
├── src/
│   ├── components/        # Componentes reutilizables
│   │   └── forms/        # Formularios con react-hook-form
│   ├── screens/          # Pantallas principales
│   ├── services/         # Servicios de negocio
│   ├── types/           # Tipos TypeScript
│   └── config/          # Configuración (Firebase, etc.)
├── assets/              # Imágenes y recursos
└── app.json            # Configuración de Expo
```

## 🔧 Servicios Principales

### AuthService
- Login y registro de usuarios
- Gestión de sesiones
- Validación de credenciales

### LocationService  
- Obtener ubicación actual
- Tracking en background
- Cálculo de distancias

### StorageService
- Almacenamiento local con MMKV
- Cache de datos
- Preferencias de usuario

### AdsService
- Anuncios intersticiales
- Anuncios recompensados
- Control de frecuencia

## 📦 Build para Producción

### APK para Android
```bash
# Generar APK
npx eas build --platform android

# Generar AAB (para Play Store)
npx eas build --platform android --build-type archive
```

### iOS
```bash
# Generar IPA
npx eas build --platform ios
```

## 🔄 Migración desde Flutter

La aplicación mantiene compatibilidad con:
- **Package ID**: `com.tuempresa.joby`
- **Base de datos**: Firebase (misma colección)
- **Versión**: `1.0.18` (actualización incremental)

## 🤝 Contribuir

1. Fork del proyecto
2. Crear feature branch: `git checkout -b feature/nueva-funcionalidad`
3. Commit: `git commit -am 'Agregar nueva funcionalidad'`
4. Push: `git push origin feature/nueva-funcionalidad`
5. Pull Request

## 📄 Licencia

Este proyecto es propiedad de Joby App. Todos los derechos reservados.

## 🆘 Soporte

Para soporte técnico:
- Revisar la documentación de Expo: https://docs.expo.dev
- Issues del proyecto en GitHub
- Documentación de Firebase: https://firebase.google.com/docs
