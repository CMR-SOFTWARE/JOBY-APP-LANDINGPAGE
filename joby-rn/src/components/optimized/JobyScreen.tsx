// Componente base optimizado para todas las pantallas
import React from 'react';
import { View, Text, StyleSheet, StatusBar } from 'react-native';
import { useJobyApp } from '../../hooks/useJobyApp';

interface JobyScreenProps {
  children: React.ReactNode;
  title?: string;
  showBackButton?: boolean;
  onBackPress?: () => void;
}

export const JobyScreen: React.FC<JobyScreenProps> = ({ 
  children, 
  title, 
  showBackButton = false, 
  onBackPress 
}) => {
  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor="#FFFFFF" />
      <View style={styles.container}>
        {title && (
          <View style={styles.header}>
            {showBackButton && (
              <Text style={styles.backButton} onPress={onBackPress}>←</Text>
            )}
            <Text style={styles.headerTitle}>{title}</Text>
          </View>
        )}
        <View style={styles.content}>
          {children}
        </View>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    fontSize: 24,
    color: '#FF7A22',
    fontWeight: 'bold',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FF7A22',
    flex: 1,
  },
  content: {
    flex: 1,
  },
});

export default JobyScreen;
