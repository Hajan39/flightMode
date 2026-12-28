import { StyleSheet } from "react-native";

import GameCardRow from "@/components/home/GameCardRow";
import { Text } from "@/components/Themed";
import { Spacing } from "@/constants/Spacing";
import { gameRegistry } from "@/data/games";
import type { TranslationKey } from "@/i18n/translations";
import { useDiscoveryStore } from "@/store/useDiscoveryStore";

interface Props {
  onOpenGame: (gameId: string) => void;
  /** The caller's `t()`, so titles and the duration follow the app language. */
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  title: string;
}

const MAX_ITEMS = 4;

export default function NewToTryRow({ title, t, onOpenGame }: Props) {
  const seenGameIds = useDiscoveryStore((s) => s.seenGameIds);

  // The registry grows by appending, so newest games come first here: an
  // update's new games show up on Home, not the oldest unplayed ones.
  const unseen = [...gameRegistry]
    .reverse()
    .filter((game) => !seenGameIds.includes(game.id))
    .slice(0, MAX_ITEMS);

  if (unseen.length === 0) {
    return null;
  }

  return (
    <>
      <Text style={styles.sectionTitle}>{title}</Text>
      <GameCardRow
        items={unseen.map((game) => ({
          id: game.id,
          meta: t("minutesShort", { minutes: game.estimatedTime }),
          title: t(game.titleKey),
        }))}
        onOpenGame={onOpenGame}
      />
    </>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
    marginTop: Spacing["3xl"],
  },
});
