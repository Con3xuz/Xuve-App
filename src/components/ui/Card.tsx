import React, { useMemo } from 'react';
import { View, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { SPACING, BORDER_RADIUS, SHADOWS, type XuveColors } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'elevated' | 'outlined' | 'glass' | 'neon';
}

export const Card: React.FC<CardProps> = ({
  children,
  style,
  variant = 'default',
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const getVariantStyle = () => {
    switch (variant) {
      case 'elevated':
        return [styles.card, styles.elevated];
      case 'outlined':
        return [styles.card, styles.outlined];
      case 'glass':
        return [styles.card, styles.glass];
      case 'neon':
        return [styles.card, styles.neon];
      default:
        return [styles.card];
    }
  };

  return <View style={[...getVariantStyle(), style]}>{children}</View>;
};

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      padding: SPACING.md,
    },
    elevated: {
      ...SHADOWS.md,
    },
    outlined: {
      borderWidth: 1,
      borderColor: colors.border,
    },
    glass: {
      backgroundColor: colors.glass,
      borderWidth: 1,
      borderColor: colors.border,
    },
    neon: {
      borderWidth: 1,
      borderColor: colors.primary + '40',
      ...SHADOWS.amber,
    },
  });
}
