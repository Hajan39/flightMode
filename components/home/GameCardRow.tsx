import { ScrollView } from "react-native";

import AnimatedPressable from "@/components/AnimatedPressable";
import { homeStyles } from "@/components/home/HomeSection";
import { Text } from "@/components/Themed";
import { gameLook } from "@/constants/GameLooks";

export interface GameCardItem {
  id: string;
  /** Second line under the title (time estimate, best score, play mode…). */
  meta: string;
  title: string;
}

interface Props {
  items: GameCardItem[];
  onOpenGame: (gameId: string) => void;
}

/**
 * Horizontal row of game cards — shared by "Games for your flight",
 * "Jump back in" and "Play together".
 */
export default function GameCardRow({ items, onOpenGame }: Props) {
  return (
    <ScrollView
      contentContainerStyle={homeStyles.cardRowContent}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={homeStyles.cardRow}
    >
      {items.map((item) => (
        <AnimatedPressable
          key={item.id}
          onPress={() => onOpenGame(item.id)}
          style={[
            homeStyles.gameCard,
            {
              backgroundColor: gameLook(item.id).color,
              borderColor: gameLook(item.id).edge,
            },
          ]}
        >
          <Text
            accessibilityElementsHidden
            allowFontScaling={false}
            aria-hidden
            importantForAccessibility="no"
            style={homeStyles.gameCardArt}
          >
            {gameLook(item.id).art[1]}
          </Text>
          <Text style={homeStyles.gameCardTitle}>{item.title}</Text>
          <Text style={homeStyles.gameCardMeta}>{item.meta}</Text>
        </AnimatedPressable>
      ))}
    </ScrollView>
  );
}
