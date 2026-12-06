import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';
import type { Palette } from '../../theme/tokens';
import { radius, spacing, typography } from '../../theme/tokens';

import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';
type Props = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  editable?: boolean;
  autoCorrect?: boolean;
};

export function Field({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, multiline, editable = true, autoCorrect }: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, focused && styles.inputFocused, multiline && styles.multiline]}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        multiline={multiline}
        editable={editable}
        autoCorrect={autoCorrect}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  group: { gap: 6 },
  label: { fontSize: typography.body, fontWeight: '700', color: colors.text },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: typography.bodyLarge,
  },
  inputFocused: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  multiline: { minHeight: 88, textAlignVertical: 'top', paddingTop: spacing.sm },
});
