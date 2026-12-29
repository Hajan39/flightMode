import { Ionicons } from "@expo/vector-icons";

import AnimatedPressable from "@/components/AnimatedPressable";
import { homeStyles } from "@/components/home/HomeSection";
import IconBadge from "@/components/IconBadge";
import { pictureOf } from "@/components/PictureText";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { LOOKS } from "@/constants/GameLooks";
import { type Destination, getDestinationCity } from "@/data/destinations";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
  destination: Destination | undefined;
  onPress: () => void;
}

/** Link to destination tips — highlighted when the flight has a destination. */
export default function DestinationCard({ destination, onPress }: Props) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { language, t } = useTranslation();

  return (
    <AnimatedPressable
      onPress={onPress}
      style={[
        homeStyles.featuredCard,
        {
          backgroundColor: destination ? theme.accentSoft : theme.card,
          borderColor: destination ? theme.tint : theme.border,
        },
      ]}
    >
      <IconBadge
        look={LOOKS.orange}
        picture={(destination && pictureOf(destination.emoji)?.[0]) || "earth"}
      />
      <View
        darkColor="transparent"
        lightColor="transparent"
        style={homeStyles.featuredBody}
      >
        <Text style={homeStyles.featuredTitle}>
          {destination
            ? t("homeDestinationTipsFor", {
                city: getDestinationCity(destination, language),
              })
            : t("homeDestinationsCta")}
        </Text>
      </View>
      <Ionicons color={theme.mutedText} name="chevron-forward" size={20} />
    </AnimatedPressable>
  );
}
