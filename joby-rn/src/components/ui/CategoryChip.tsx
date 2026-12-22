import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import Theme from '../../constants/theme';

interface CategoryChipProps {
  title: string;
  active?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
}

const CategoryChip: React.FC<CategoryChipProps> = ({
  title,
  active = false,
  onPress,
  style,
}) => {
  return (
    <TouchableOpacity
      style={[
        styles.chip,
        active ? styles.activeChip : styles.inactiveChip,
        style as any,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={[
        styles.chipText,
        active ? styles.activeChipText : styles.inactiveChipText
      ]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  activeChip: {
    backgroundColor: '#FF7A22',
    borderColor: '#FF7A22',
  },
  inactiveChip: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E5E7EB',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500' as const,
  },
  activeChipText: {
    color: '#FFFFFF',
  },
  inactiveChipText: {
    color: '#1F2937',
  },
});

export default CategoryChip;
