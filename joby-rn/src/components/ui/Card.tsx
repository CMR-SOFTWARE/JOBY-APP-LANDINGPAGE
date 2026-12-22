import React from 'react';
import {
  View,
  StyleSheet,
  ViewStyle,
  TouchableOpacity,
} from 'react-native';
import Theme from '../../constants/theme';

interface CardProps {
  children: React.ReactNode;
  variant?: 'container' | 'compact';
  style?: ViewStyle;
  onPress?: () => void;
  disabled?: boolean;
}

const Card: React.FC<CardProps> = ({
  children,
  variant = 'container',
  style,
  onPress,
  disabled = false,
}) => {
  const cardStyle = {
    ...Theme.components.card[variant],
    ...style,
  };

  if (onPress) {
    return (
      <TouchableOpacity
        style={[cardStyle, disabled && { opacity: 0.6 }]}
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.8}
      >
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={cardStyle}>{children}</View>;
};

export default Card;
