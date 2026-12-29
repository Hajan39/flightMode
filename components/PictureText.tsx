import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Children } from "react";
import { type StyleProp, StyleSheet, type TextStyle } from "react-native";

import { Text, type TextProps } from "@/components/Themed";
import { PICTURES } from "@/constants/Pictures";

// Longest keys first: "pilot" contains "plane".
const KEYS = Object.keys(PICTURES).sort((a, b) => b.length - a.length);
/** A known picture that is not marked as plain text (U+FE0E). */
const PICTURE = new RegExp(`((?:${KEYS.join("|")})\\uFE0F?(?!\\uFE0E))`, "u");
const VARIATION = /\uFE0F$/;

export function pictureOf(part: string) {
  return PICTURES[part] ?? PICTURES[part.replace(VARIATION, "")];
}

/** Splits a text into plain parts and pictures (odd positions). */
export function splitPictures(text: string): string[] {
  return text.split(PICTURE);
}

type Props = Omit<TextProps, "children" | "style"> & {
  /** Text and numbers only. */
  children: React.ReactNode;
  /** One colour for all pictures instead of their own. */
  pictureColor?: string;
  style?: StyleProp<TextStyle>;
};

/**
 * Text that draws every known emoji as an icon, the same on every device.
 * Screen readers still get the text with the emoji, whose name they can read.
 */
export default function PictureText({
  children,
  pictureColor,
  style,
  ...rest
}: Props) {
  const size = StyleSheet.flatten(style)?.fontSize ?? 14;
  const text = Children.toArray(children).join("");
  const parts = splitPictures(text);
  return (
    <Text
      accessibilityLabel={parts.length > 1 ? text : undefined}
      style={style}
      {...rest}
    >
      {parts.map((part, i) => {
        const picture = i % 2 === 1 ? pictureOf(part) : undefined;
        return picture ? (
          <MaterialCommunityIcons
            allowFontScaling={rest.allowFontScaling ?? true}
            color={pictureColor ?? picture[1]}
            key={`p${String(i)}`}
            maxFontSizeMultiplier={rest.maxFontSizeMultiplier}
            name={picture[0]}
            size={Math.round(size * 1.1)}
          />
        ) : (
          part
        );
      })}
    </Text>
  );
}
