export interface User {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  role: 'user' | 'worker' | 'admin';
  createdAt: Date;
  lastLoginAt?: Date;
}

export interface Worker {
  uid: string;
  email: string;
  name: string;
  phone: string;
  areas: string[];
  description?: string;
  photoURL?: string;
  rating: number;
  isAvailable: boolean;
  location?: {
    latitude: number;
    longitude: number;
  };
  createdAt: Date;
  lastActiveAt?: Date;
}

export interface Area {
  id: string;
  name: string;
  description?: string;
  createdAt: Date;
}

export interface ServiceRequest {
  id: string;
  userId: string;
  workerId?: string;
  area: string;
  description: string;
  status: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
  location: {
    latitude: number;
    longitude: number;
    address?: string;
  };
  createdAt: Date;
  acceptedAt?: Date;
  completedAt?: Date;
  price?: number;
}
