import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Palette } from '../../theme/tokens';
import { radius, shadow, spacing, typography } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';
type Props = {
  title: string;
  onPress: () => void | Promise<void>;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
};

export function Button({ title, onPress, variant = 'primary', disabled, loading }: Props) {
  const { colors, gradients } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const isPrimary = variant === 'primary';
  const isDanger = variant === 'danger';
  const textColor = variant === 'secondary' ? colors.primary : colors.white;
  const content = loading ? (
    <ActivityIndicator color={textColor} />
  ) : (
    <Text style={[styles.text, { color: textColor }]}>{title}</Text>
  );

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => void onPress()}
      style={({ pressed }) => [
        styles.button,
        !isPrimary && [styles.plain, { backgroundColor: isDanger ? colors.danger : colors.surface }],
        variant === 'secondary' && styles.border,
        pressed && styles.pressed,
        (disabled || loading) && styles.disabled,
      ]}
    >
      {isPrimary ? (
        <LinearGradient
          colors={gradients.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.inner}
        >
          {content}
        </LinearGradient>
      ) : (
        <View style={styles.inner}>{content}</View>
      )}
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    overflow: 'hidden',
    ...shadow.sm,
  },
  plain: {
    minHeight: 50,
  },
  inner: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  border: { borderWidth: 1.5, borderColor: colors.primary },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.5 },
  text: { fontSize: typography.bodyLarge, fontWeight: '700', letterSpacing: 0.2 },
});
