import { Ionicons } from "@expo/vector-icons";
import { type ComponentProps, useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import PictureText from "@/components/PictureText";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight } from "@/constants/Typography";
import { useHaptic } from "@/hooks/useHaptic";
import { useTabletLayout } from "@/hooks/useTabletLayout";
import { useTranslation } from "@/hooks/useTranslation";
import { matchesSearch } from "@/utils/searchText";

export interface SelectItem {
  /** Extra text the search matches (e.g. the English name). */
  keywords?: string;
  /** Short leading text: a currency code or an emoji. */
  leading?: string;
  subtitle?: string;
  title: string;
  /** Short trailing text, e.g. a currency symbol. */
  trailing?: string;
  value: string;
}

interface Props {
  icon?: ComponentProps<typeof Ionicons>["name"];
  items: SelectItem[];
  /** What is being chosen: read with the value and shown above the list. */
  label: string;
  onSelect: (value: string) => void;
  /** Shows a search box above the list. */
  searchPlaceholder?: string;
  selected: string;
}

// Fixed so the list can open at the selected row.
const ROW_HEIGHT = 60;
const ROW_GAP = Spacing.sm;
const ROW_FONT_SCALE = 1.3;

/**
 * One field that shows the current choice and opens the full list. Use it
 * instead of a sideways-scrolling chip row for anything longer than a few
 * options.
 */
export default function SelectField({
  icon,
  items,
  label,
  onSelect,
  searchPlaceholder,
  selected,
}: Props) {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const haptic = useHaptic();
  const { capStyle } = useTabletLayout();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const current = items.find((item) => item.value === selected);
  const visible = useMemo(
    () =>
      items.filter((item) =>
        matchesSearch(
          query,
          item.title,
          item.subtitle,
          item.leading,
          item.keywords
        )
      ),
    [items, query]
  );
  const selectedIndex = items.findIndex((item) => item.value === selected);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <Pressable
        accessibilityLabel={`${label}: ${current?.title ?? selected}`}
        accessibilityRole="button"
        onPress={() => {
          haptic.tap();
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.field,
          { backgroundColor: theme.card, borderColor: theme.border },
          pressed && styles.pressed,
        ]}
      >
        {icon ? <Ionicons color={theme.tint} name={icon} size={20} /> : null}
        {current?.leading ? (
          <PictureText style={[styles.fieldLeading, { color: theme.tint }]}>
            {current.leading}
          </PictureText>
        ) : null}
        <Text
          numberOfLines={1}
          style={[styles.fieldText, { color: theme.text }]}
        >
          {current?.title ?? selected}
        </Text>
        <Ionicons color={theme.mutedText} name="chevron-down" size={18} />
      </Pressable>

      <Modal
        animationType="slide"
        onRequestClose={close}
        presentationStyle="pageSheet"
        visible={open}
      >
        <SafeAreaView
          edges={["top", "bottom"]}
          style={[styles.sheet, { backgroundColor: theme.background }]}
        >
          <View
            darkColor="transparent"
            lightColor="transparent"
            style={[styles.header, capStyle]}
          >
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: theme.text }]}
            >
              {label}
            </Text>
            <Pressable
              accessibilityLabel={t("gameCancel")}
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => {
                haptic.tap();
                close();
              }}
            >
              <Ionicons color={theme.mutedText} name="close" size={26} />
            </Pressable>
          </View>
          {searchPlaceholder ? (
            <View
              darkColor="transparent"
              lightColor="transparent"
              style={[styles.searchRow, capStyle]}
            >
              <TextInput
                accessibilityLabel={searchPlaceholder}
                autoCorrect={false}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={theme.mutedText}
                style={[
                  styles.search,
                  {
                    backgroundColor: theme.inputBackground,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
                value={query}
              />
            </View>
          ) : null}
          <FlatList
            contentContainerStyle={[styles.list, capStyle]}
            data={visible}
            getItemLayout={(_, index) => ({
              index,
              length: ROW_HEIGHT,
              offset: index * (ROW_HEIGHT + ROW_GAP),
            })}
            initialScrollIndex={selectedIndex > 3 ? selectedIndex - 2 : 0}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(item) => item.value}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.mutedText }]}>
                {t("exploreNoResults")}
              </Text>
            }
            renderItem={({ item }) => {
              const active = item.value === selected;
              return (
                <Pressable
                  accessibilityLabel={[item.title, item.subtitle, item.leading]
                    .filter(Boolean)
                    .join(", ")}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    haptic.tap();
                    onSelect(item.value);
                    close();
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: active ? theme.accentSoft : theme.card,
                      borderColor: active ? theme.tint : theme.border,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  {item.leading ? (
                    <PictureText
                      maxFontSizeMultiplier={ROW_FONT_SCALE}
                      style={[styles.rowLeading, { color: theme.tint }]}
                    >
                      {item.leading}
                    </PictureText>
                  ) : null}
                  <View
                    darkColor="transparent"
                    lightColor="transparent"
                    style={styles.rowText}
                  >
                    <Text
                      maxFontSizeMultiplier={ROW_FONT_SCALE}
                      numberOfLines={1}
                      style={[styles.rowTitle, { color: theme.text }]}
                    >
                      {item.title}
                    </Text>
                    {item.subtitle ? (
                      <Text
                        maxFontSizeMultiplier={ROW_FONT_SCALE}
                        numberOfLines={1}
                        style={[styles.rowSub, { color: theme.mutedText }]}
                      >
                        {item.subtitle}
                      </Text>
                    ) : null}
                  </View>
                  {item.trailing ? (
                    <Text
                      maxFontSizeMultiplier={ROW_FONT_SCALE}
                      style={[styles.rowSub, { color: theme.mutedText }]}
                    >
                      {item.trailing}
                    </Text>
                  ) : null}
                  {active ? (
                    <Ionicons color={theme.tint} name="checkmark" size={22} />
                  ) : null}
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  empty: {
    fontSize: FontSize.base,
    marginTop: Spacing.xl,
    textAlign: "center",
  },
  field: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  fieldLeading: { fontSize: FontSize.md, fontWeight: FontWeight.extrabold },
  fieldText: { flex: 1, fontSize: FontSize.md, fontWeight: FontWeight.medium },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  list: {
    gap: ROW_GAP,
    paddingBottom: Spacing["4xl"],
    paddingHorizontal: Spacing.lg,
  },
  pressed: { opacity: 0.6 },
  row: {
    alignItems: "center",
    borderRadius: Radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: Spacing.md,
    height: ROW_HEIGHT,
    paddingHorizontal: Spacing.lg,
  },
  rowLeading: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.extrabold,
    minWidth: 40,
  },
  rowSub: { fontSize: FontSize.sm },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: FontSize.md, fontWeight: FontWeight.medium },
  search: {
    borderRadius: Radius.card,
    borderWidth: 1,
    fontSize: FontSize.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  searchRow: { paddingBottom: Spacing.md, paddingHorizontal: Spacing.lg },
  sheet: { flex: 1 },
  title: { flex: 1, fontSize: FontSize.xl, fontWeight: FontWeight.bold },
});
