import React from 'react';
import {
  TouchableOpacity,
  Text,
  View,
  ViewStyle,
  TextStyle,
  ActivityIndicator,
} from 'react-native';
import Theme from '../../constants/theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
}

const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  style,
  textStyle,
  icon,
  iconPosition = 'left',
}) => {
  const getButtonStyle = (): ViewStyle => {
    const baseStyle = {
      ...Theme.components.button[variant],
      opacity: disabled || loading ? 0.6 : 1,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    };

    // Adjust size
    switch (size) {
      case 'sm':
        return {
          ...baseStyle,
          paddingVertical: 12,
          paddingHorizontal: 20,
        };
      case 'lg':
        return {
          ...baseStyle,
          paddingVertical: 20,
          paddingHorizontal: 32,
        };
      default:
        return baseStyle;
    }
  };

  const getTextStyle = (): TextStyle => {
    const baseStyle: TextStyle = {
      fontSize: Theme.typography.fontSize.base,
      fontWeight: Theme.typography.fontWeight.semibold as TextStyle['fontWeight'],
      color: variant === 'primary' ? Theme.colors.textLight : Theme.colors.text,
    };

    // Adjust size
    switch (size) {
      case 'sm':
        return {
          ...baseStyle,
          fontSize: Theme.typography.fontSize.sm,
        };
      case 'lg':
        return {
          ...baseStyle,
          fontSize: Theme.typography.fontSize.lg,
        };
      default:
        return baseStyle;
    }
  };

  const renderContent = () => {
    if (loading) {
      return <ActivityIndicator color={variant === 'primary' ? Theme.colors.textLight : Theme.colors.primary} />;
    }

    const iconElement = icon && (
      <View style={iconPosition === 'left' ? { marginRight: 8 } : { marginLeft: 8 }}>
        {icon}
      </View>
    );

    return (
      <>
        {iconPosition === 'left' && iconElement}
        <Text style={[getTextStyle(), textStyle]}>{title}</Text>
        {iconPosition === 'right' && iconElement}
      </>
    );
  };

  return (
    <TouchableOpacity
      style={[getButtonStyle(), style]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
    >
      {renderContent()}
    </TouchableOpacity>
  );
};

export default Button;
