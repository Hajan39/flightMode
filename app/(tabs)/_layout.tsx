import { Ionicons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { pluralKey } from "@/components/plural";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { useTranslation } from "@/hooks/useTranslation";
import { useAchievementStore } from "@/store/useAchievementStore";
import { useAudioStore } from "@/store/useAudioStore";

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { language, t } = useTranslation();
  const router = useRouter();
  const activeSoundId = useAudioStore((s) => s.activeSoundId);
  const activeLabelKey = useAudioStore((s) => s.activeLabelKey);
  const stopSound = useAudioStore((s) => s.stopSound);
  const newUnlockedCount = useAchievementStore((s) => s.newUnlockedIds.length);

  return (
    <Tabs
      screenOptions={{
        headerRight: () => (
          <View
            style={{
              alignItems: "center",
              flexDirection: "row",
              gap: 12,
              paddingRight: 16,
            }}
          >
            {activeSoundId ? (
              <View
                style={{ alignItems: "center", flexDirection: "row", gap: 6 }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.tint,
                    fontSize: 12,
                    fontWeight: "700",
                    maxWidth: 84,
                  }}
                >
                  {activeLabelKey ? t(activeLabelKey) : t("audioFallback")}
                </Text>
                <Pressable
                  accessibilityLabel={t("a11yStopSound")}
                  accessibilityRole="button"
                  hitSlop={12}
                  onPress={stopSound}
                >
                  <Ionicons
                    color={theme.tint}
                    name="stop-circle-outline"
                    size={22}
                  />
                </Pressable>
              </View>
            ) : null}
            <Pressable
              accessibilityLabel={
                newUnlockedCount > 0
                  ? t(
                      pluralKey(language, newUnlockedCount, {
                        few: "a11yProfileNewAchievementsFew",
                        many: "a11yProfileNewAchievementsMany",
                        one: "a11yProfileNewAchievementsOne",
                        other: "a11yProfileNewAchievementsOther",
                      }),
                      { count: newUnlockedCount }
                    )
                  : t("a11yOpenProfile")
              }
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => router.push("/profile")}
            >
              <View>
                <Ionicons
                  color={theme.text}
                  name="person-circle-outline"
                  size={22}
                />
                {newUnlockedCount > 0 && (
                  <View
                    style={{
                      alignItems: "center",
                      backgroundColor: theme.tint,
                      borderRadius: 999,
                      justifyContent: "center",
                      minHeight: 16,
                      minWidth: 16,
                      paddingHorizontal: 3,
                      position: "absolute",
                      right: -4,
                      top: -4,
                    }}
                  >
                    <Text
                      maxFontSizeMultiplier={1.6}
                      style={{
                        color: theme.onTint,
                        fontSize: 10,
                        fontWeight: "700",
                      }}
                    >
                      {newUnlockedCount}
                    </Text>
                  </View>
                )}
              </View>
            </Pressable>
            <Pressable
              accessibilityLabel={t("a11yOpenSettings")}
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => router.push("/settings")}
            >
              <Ionicons color={theme.text} name="settings-outline" size={22} />
            </Pressable>
          </View>
        ),
        headerShown: true,
        headerStyle: {
          backgroundColor: theme.headerBackground,
          borderBottomColor: theme.border,
        },
        headerTintColor: theme.text,
        headerTitleStyle: {
          color: theme.text,
        },
        sceneStyle: {
          backgroundColor: theme.background,
        },
        tabBarActiveTintColor: theme.tint,
        tabBarInactiveTintColor: theme.tabIconDefault,
        // Keep the whole line box: the 49 dp bar otherwise clips g / y / j.
        tabBarLabelStyle: { flexShrink: 0, lineHeight: 13 },
        tabBarStyle: {
          backgroundColor: theme.headerBackground,
          borderTopColor: theme.border,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              color={color as string}
              name={focused ? "home" : "home-outline"}
              size={size}
            />
          ),
          title: t("tabsHome"),
        }}
      />
      <Tabs.Screen
        name="games"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              color={color as string}
              name={focused ? "game-controller" : "game-controller-outline"}
              size={size}
            />
          ),
          title: t("tabsGames"),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              color={color as string}
              name={focused ? "compass" : "compass-outline"}
              size={size}
            />
          ),
          title: t("tabsExplore"),
        }}
      />
      <Tabs.Screen
        name="relax"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons
              color={color as string}
              name={focused ? "leaf" : "leaf-outline"}
              size={size}
            />
          ),
          title: t("tabsRelax"),
        }}
      />
    </Tabs>
  );
}
