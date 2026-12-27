import type { ReactNode } from "react";
import { View as RNView, StyleSheet } from "react-native";

import { Text } from "@/components/Themed";
import { type GameLook, ON_LOOK } from "@/constants/GameLooks";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";

interface Props {
  /** Picture of the game, about 120 points tall. */
  art: ReactNode;
  description: string;
  look: GameLook;
  title: string;
}

/** Colourful card with the picture and name on the start screen of a game. */
export default function GameHero({ art, description, look, title }: Props) {
  return (
    <RNView
      style={[
        styles.hero,
        { backgroundColor: look.color, borderBottomColor: look.edge },
      ]}
    >
      <RNView style={[styles.bubble, { backgroundColor: look.soft }]} />
      <RNView
        style={[
          styles.bubble,
          styles.bubbleLow,
          { backgroundColor: look.soft },
        ]}
      />
      <RNView
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.art}
      >
        {art}
      </RNView>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.desc}>{description}</Text>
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
  title: {
    color: ON_LOOK,
    fontSize: FontSize["3xl"],
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
});
