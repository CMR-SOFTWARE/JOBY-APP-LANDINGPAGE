import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';

const LocationSetupScreen: React.FC = () => {
  const router = useRouter();
  useEffect(() => { router.replace('/client/home'); }, []);
  return null;
};

export default LocationSetupScreen;
