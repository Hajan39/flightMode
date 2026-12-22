/**
 * Learn more about Light and Dark modes:
 * https://docs.expo.io/guides/color-schemes/
 */
import type { ComponentProps } from "react";
import { Text as DefaultText, View as DefaultView } from "react-native";
import Colors from "@/constants/Colors";
import { baseScheme } from "./colorSchemes";
import { useColorScheme } from "./useColorScheme";

interface ThemeProps {
  crazyColor?: string;
  darkColor?: string;
  lightColor?: string;
}

export type TextProps = ThemeProps & ComponentProps<typeof DefaultText>;
export type ViewProps = ThemeProps & ComponentProps<typeof DefaultView>;

export function useThemeColor(
  props: { light?: string; dark?: string; crazy?: string },
  colorName: keyof typeof Colors.light &
    keyof typeof Colors.dark &
    keyof typeof Colors.crazy
) {
  const theme = useColorScheme();
  let colorFromProps = props[baseScheme(theme)];
  // The same colour for light and dark (typically "transparent") means "not
  // themed": use it in the crazy theme too, instead of painting the theme
  // background behind text inside cards.
  if (!colorFromProps && props.light && props.light === props.dark) {
    colorFromProps = props.light;
  }

  if (colorFromProps) {
    return colorFromProps;
  }
  return Colors[theme][colorName];
}

export function Text(props: TextProps) {
  const { style, lightColor, darkColor, crazyColor, ...otherProps } = props;
  const color = useThemeColor(
    { crazy: crazyColor, dark: darkColor, light: lightColor },
    "text"
  );

  return <DefaultText style={[{ color }, style]} {...otherProps} />;
}

export function View(props: ViewProps) {
  const { style, lightColor, darkColor, crazyColor, ...otherProps } = props;
  const backgroundColor = useThemeColor(
    { crazy: crazyColor, dark: darkColor, light: lightColor },
    "background"
  );

  return <DefaultView style={[{ backgroundColor }, style]} {...otherProps} />;
}
