import React, { useMemo } from 'react';
import {
  TouchableOpacity, Text, StyleSheet, ActivityIndicator,
  ViewStyle, TextStyle, StyleProp,
} from 'react-native';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export const Button: React.FC<ButtonProps> = ({
  title, onPress, variant = 'primary', size = 'md',
  loading = false, disabled = false, icon, style, textStyle,
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const isDisabled = disabled || loading;

  const getButtonStyle = (): ViewStyle[] => {
    const s: ViewStyle[] = [styles.button, styles[`button_${size}` as keyof typeof styles] as ViewStyle];
    switch (variant) {
      case 'secondary': s.push(styles.buttonSecondary); break;
      case 'outline':   s.push(styles.buttonOutline);   break;
      case 'ghost':     s.push(styles.buttonGhost);     break;
      case 'danger':    s.push(styles.buttonDanger);    break;
      default:          s.push(styles.buttonPrimary);   break;
    }
    if (isDisabled) s.push(variant === 'outline' ? styles.buttonOutlineDisabled : styles.buttonDisabled);
    return s;
  };

  const getTextStyle = (): TextStyle[] => {
    const s: TextStyle[] = [styles.text, styles[`text_${size}` as keyof typeof styles] as TextStyle];
    switch (variant) {
      case 'outline': s.push(styles.textOutline); if (isDisabled) s.push(styles.textDisabledOutline); break;
      case 'ghost':   s.push(styles.textGhost);   break;
      case 'danger':  s.push(styles.textDanger);  break;
      default:        s.push(styles.textPrimary);  break;
    }
    return s;
  };

  return (
    <TouchableOpacity style={[getButtonStyle(), style]} onPress={onPress} disabled={isDisabled} activeOpacity={0.7}>
      {loading
        ? <ActivityIndicator color={variant === 'outline' ? colors.primary : colors.textOnPrimary} />
        : <>{icon}<Text style={[getTextStyle(), textStyle]}>{title}</Text></>
      }
    </TouchableOpacity>
  );
};

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    button:               { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: BORDER_RADIUS.lg, gap: SPACING.sm },
    button_sm:            { paddingVertical: SPACING.sm,  paddingHorizontal: SPACING.md, minHeight: 36 },
    button_md:            { paddingVertical: SPACING.md,  paddingHorizontal: SPACING.lg, minHeight: 48 },
    button_lg:            { paddingVertical: SPACING.lg,  paddingHorizontal: SPACING.xl, minHeight: 56 },
    buttonPrimary:        { backgroundColor: colors.primary },
    buttonSecondary:      { backgroundColor: colors.secondary },
    buttonOutline:        { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.primary },
    buttonGhost:          { backgroundColor: 'transparent' },
    buttonDanger:         { backgroundColor: colors.accent },
    buttonDisabled:       { backgroundColor: colors.border, opacity: 0.5 },
    buttonOutlineDisabled:{ borderColor: colors.border, opacity: 0.5 },
    text:                 { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
    text_sm:              { fontSize: FONT_SIZE.sm },
    text_md:              { fontSize: FONT_SIZE.md },
    text_lg:              { fontSize: FONT_SIZE.lg },
    textPrimary:          { color: colors.textOnPrimary },
    textOutline:          { color: colors.primary },
    textGhost:            { color: colors.text },
    textDanger:           { color: '#fff' },
    textDisabledOutline:  { color: colors.textLight },
  });
}
