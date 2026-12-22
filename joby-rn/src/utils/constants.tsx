// Constantes centralizadas - reduce duplicación
export const COLORS = {
  primary: '#FF7A22',
  white: '#FFFFFF',
  black: '#1F2937',
  gray: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
  },
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
} as const;

export const SIZES = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const FONT_SIZES = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 28,
  '4xl': 32,
  '5xl': 48,
} as const;

export const ROUTES = {
  auth: {
    login: '/(auth)/login',
    signup: '/(auth)/signup',
    signupWorker: '/(auth)/signup-worker',
  },
  user: {
    home: '/client/home',
    listArea: '/(user)/list-area',
    nearbyWorkers: '/(user)/nearby-workers',
  },
  worker: {
    home: '/worker/home',
    profile: '/(worker)/profile',
    editProfile: '/(worker)/edit-profile',
  },
  admin: {
    home: '/admin/home',
    managePasswords: '/(admin)/manage-passwords',
  },
} as const;

export const USER_ROLES = {
  ADMIN: 'admin',
  WORKER: 'worker',
  CLIENT: 'client',
} as const;

export const WORKER_STATUS = {
  AVAILABLE: 'available',
  BUSY: 'busy',
  OFFLINE: 'offline',
} as const;
