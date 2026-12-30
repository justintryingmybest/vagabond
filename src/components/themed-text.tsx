import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { Fonts, fontFor, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?:
    | 'default'
    | 'title'
    | 'small'
    | 'smallBold'
    | 'subtitle'
    | 'heading'
    | 'caption'
    | 'link'
    | 'linkPrimary'
    | 'code';
  themeColor?: ThemeColor;
};

/**
 * Text in Plus Jakarta Sans. Custom fonts need one family per weight, so the
 * fontWeight in the style picks the family and is then dropped.
 */
export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const flat = (StyleSheet.flatten([styles[type], style]) ?? {}) as TextStyle;
  const { fontWeight, ...restStyle } = flat;
  const family = type === 'code' ? { fontFamily: Fonts.mono } : { fontFamily: fontFor(fontWeight) };
  return (
    <Text
      style={[
        { color: type === 'linkPrimary' ? theme.tint : theme[themeColor ?? 'text'] },
        restStyle,
        family,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  caption: { fontSize: 12, lineHeight: 16, fontWeight: 600 },
  small: { fontSize: 14, lineHeight: 20, fontWeight: 500 },
  smallBold: { fontSize: 14, lineHeight: 20, fontWeight: 700 },
  default: { fontSize: 16, lineHeight: 24, fontWeight: 500 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: 800, letterSpacing: -0.3 },
  title: { fontSize: 44, fontWeight: 800, lineHeight: 48, letterSpacing: -1 },
  subtitle: { fontSize: 32, lineHeight: 38, fontWeight: 800, letterSpacing: -0.8 },
  link: { lineHeight: 30, fontSize: 14, fontWeight: 600 },
  linkPrimary: { lineHeight: 30, fontSize: 14, fontWeight: 700 },
  code: { fontSize: 12 },
});
