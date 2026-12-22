import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';

interface RoadmapPlaceholderProps {
  icon: string;
  title: string;
  subtitle: string;
  description: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export default function RoadmapPlaceholder({
  icon,
  title,
  subtitle,
  description,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
}: RoadmapPlaceholderProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon as any} size={56} color={colors.textLight} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      <Text style={styles.description}>{description}</Text>

      {primaryActionLabel && onPrimaryAction ? (
        <TouchableOpacity style={styles.primaryBtn} onPress={onPrimaryAction}>
          <Text style={styles.primaryBtnText}>{primaryActionLabel}</Text>
        </TouchableOpacity>
      ) : null}

      {secondaryActionLabel && onSecondaryAction ? (
        <TouchableOpacity style={styles.secondaryBtn} onPress={onSecondaryAction}>
          <Text style={styles.secondaryBtnText}>{secondaryActionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SPACING.lg,
      backgroundColor: colors.background,
    },
    iconWrap: {
      width: 94,
      height: 94,
      borderRadius: 47,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: SPACING.lg,
    },
    title: {
      fontSize: FONT_SIZE.xl,
      fontWeight: 'bold',
      color: colors.text,
      letterSpacing: 1.2,
      textAlign: 'center',
    },
    subtitle: {
      marginTop: SPACING.xs,
      fontSize: FONT_SIZE.md,
      color: colors.primary,
      fontWeight: '600',
      textAlign: 'center',
    },
    description: {
      marginTop: SPACING.md,
      textAlign: 'center',
      fontSize: FONT_SIZE.md,
      color: colors.textSecondary,
      lineHeight: 22,
    },
    primaryBtn: {
      marginTop: SPACING.xl,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      backgroundColor: colors.primary,
      minWidth: 220,
    },
    primaryBtnText: {
      color: colors.textOnPrimary,
      fontSize: FONT_SIZE.sm,
      fontWeight: '700',
      letterSpacing: 0.8,
    },
    secondaryBtn: {
      marginTop: SPACING.sm,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.primary,
      backgroundColor: colors.surface,
      minWidth: 220,
    },
    secondaryBtnText: {
      color: colors.primary,
      fontSize: FONT_SIZE.sm,
      fontWeight: '700',
      letterSpacing: 0.8,
    },
  });
}
