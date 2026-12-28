import type { ReactNode } from "react";
import { View as RNView, StyleSheet } from "react-native";

import GameArt from "@/components/GameArt";
import { Text } from "@/components/Themed";
import { type ColorLook, ON_LOOK } from "@/constants/GameLooks";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { useGameLook } from "@/hooks/useGameLook";

interface Props {
  /** Picture about 120 points tall; the emoji tiles of the game without it. */
  art?: ReactNode;
  description?: string;
  /** Colours; those of the game on the screen without it. */
  look?: ColorLook;
  title: string;
}

/** Colourful card with the picture and name on the start screen of a game. */
export default function GameHero({ art, description, look, title }: Props) {
  const gameColors = useGameLook();
  const colors = look ?? gameColors;
  return (
    <RNView
      style={[
        styles.hero,
        { backgroundColor: colors.color, borderBottomColor: colors.edge },
      ]}
    >
      <RNView style={[styles.bubble, { backgroundColor: colors.soft }]} />
      <RNView
        style={[
          styles.bubble,
          styles.bubbleLow,
          { backgroundColor: colors.soft },
        ]}
      />
      <RNView
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.art, !art && styles.tiles]}
      >
        {art ?? <GameArt look={gameColors} />}
      </RNView>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {description ? <Text style={styles.desc}>{description}</Text> : null}
    </RNView>
  );
}

const styles = StyleSheet.create({
  art: {
    alignItems: "center",
    height: 124,
    justifyContent: "center",
    marginBottom: Spacing.sm,
  },
  bubble: {
    borderRadius: 100,
    height: 200,
    opacity: 0.07,
    pointerEvents: "none",
    position: "absolute",
    right: -60,
    top: -70,
    width: 200,
  },
  bubbleLow: { bottom: -90, left: -70, right: undefined, top: undefined },
  desc: {
    ...TextStyle.hint,
    color: ON_LOOK,
    lineHeight: 20,
    textAlign: "center",
  },
  hero: {
    alignItems: "center",
    alignSelf: "stretch",
    borderBottomWidth: 6,
    borderRadius: Radius.xl,
    gap: Spacing.xs,
    overflow: "hidden",
    padding: Spacing.xl,
  },
  tiles: { height: 96, marginBottom: 0 },
  title: {
    color: ON_LOOK,
    fontSize: FontSize["3xl"],
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
});
