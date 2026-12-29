import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ScrollView } from "react-native";

import AnimatedPressable from "@/components/AnimatedPressable";
import { homeStyles } from "@/components/home/HomeSection";
import { Text } from "@/components/Themed";
import { gameLook, ON_LOOK } from "@/constants/GameLooks";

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
          <MaterialCommunityIcons
            accessibilityElementsHidden
            aria-hidden
            color={ON_LOOK}
            importantForAccessibility="no"
            name={gameLook(item.id).art[1]}
            size={42}
          />
          <Text style={homeStyles.gameCardTitle}>{item.title}</Text>
          <Text style={homeStyles.gameCardMeta}>{item.meta}</Text>
        </AnimatedPressable>
      ))}
    </ScrollView>
  );
}
