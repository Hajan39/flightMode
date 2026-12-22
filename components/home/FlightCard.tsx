import { Ionicons } from "@expo/vector-icons";
import { Linking, Pressable, View as RNView, StyleSheet } from "react-native";

import AnimatedPressable from "@/components/AnimatedPressable";
import JetlagCard from "@/components/JetlagCard";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Shadow, Spacing } from "@/constants/Spacing";
import { type Destination, getDestinationCity } from "@/data/destinations";
import { useTranslation } from "@/hooks/useTranslation";
import { getFlightProgress, getRemainingMinutes } from "@/store/useFlightStore";
import type { Flight } from "@/types/flight";
import { captureAnalyticsEvent } from "@/utils/analytics";
import type { FlightPhase } from "@/utils/flightPhase";
import { flightStatusSearchUrl } from "@/utils/flightStatusLink";
import { formatTimeInZone, getDayOffset } from "@/utils/timezone";

interface Props {
  destination: Destination | undefined;
  flight: Flight | null;
  /** Wall-clock "now" from Home's 30 s tick, so clocks refresh. */
  nowMs: number;
  onAddFlight: () => void;
  onClear: () => void;
  /** Opens the saved flight in the editor. */
  onEdit: () => void;
  /** preflight: countdown · inflight: progress · landed: "Landed". */
  phase: FlightPhase;
}

/** "Departs in …" for the preflight phase (days once it's 2+ days away). */
function useDepartsInLabel(flight: Flight | null, nowMs: number) {
  const { t } = useTranslation();
  if (!flight) {
    return "";
  }
  const totalMinutes = Math.max(
    0,
    Math.ceil((flight.departureTime - nowMs) / 60_000)
  );
  const hours = Math.floor(totalMinutes / 60);
  if (hours >= 48) {
    return t("flightDepartsInDays", {
      days: Math.floor(hours / 24),
      hours: hours % 24,
    });
  }
  return t("flightDepartsIn", { hours, minutes: totalMinutes % 60 });
}

/** Active-flight card (progress, clocks, jet lag) or the "add your flight" prompt. */
export default function FlightCard({
  flight,
  destination,
  nowMs,
  onClear,
  onAddFlight,
  onEdit,
  phase,
}: Props) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme];
  const { language, t } = useTranslation();
  const departsInLabel = useDepartsInLabel(flight, nowMs);
  const landed = phase === "landed";
  const preflight = phase === "preflight";

  if (!flight) {
    return (
      <AnimatedPressable
        onPress={onAddFlight}
        style={[
          styles.addFlightCard,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <Ionicons color={theme.tint} name="airplane-outline" size={30} />
        <Text style={styles.addFlightTitle}>{t("addYourFlight")}</Text>
        <Text style={[styles.addFlightSubtitle, { color: theme.mutedText }]}>
          {t("trackFlightRecommendation")}
        </Text>
      </AnimatedPressable>
    );
  }

  const statusUrl = flightStatusSearchUrl(flight.flightNumber);
  const openFlightStatus = () => {
    if (!statusUrl) {
      return;
    }
    // Coarse phase only — never the flight number.
    captureAnalyticsEvent("flight_status_opened", { phase });
    Linking.openURL(statusUrl).catch(() => {
      // No browser available — nothing useful to show.
    });
  };

  const progress = getFlightProgress(flight, nowMs);
  const remaining = getRemainingMinutes(flight, nowMs);
  const remainingRounded = Math.round(remaining);
  const remainingH = Math.floor(remainingRounded / 60);
  const remainingM = remainingRounded % 60;
  const arrivalMs = flight.departureTime + flight.duration * 60_000;
  const arrivalDate = new Date(arrivalMs);
  const arrivalTime = `${String(arrivalDate.getHours()).padStart(2, "0")}:${String(
    arrivalDate.getMinutes()
  ).padStart(2, "0")}`;
  const destinationNow = destination
    ? formatTimeInZone(nowMs, destination)
    : null;
  const arrivalLocal = destination
    ? (() => {
        const time = formatTimeInZone(arrivalMs, destination);
        // Before departure "+1 day" means the day after the departure date,
        // not after today (the flight may be days away).
        const dayOffset = getDayOffset(
          arrivalMs,
          destination,
          preflight && flight ? flight.departureTime : nowMs
        );
        return dayOffset > 0 ? `${time} ${t("nextDaySuffix")}` : time;
      })()
    : null;

  let progressText = `${Math.round(progress * 100)}% — ${t("remainingTime", {
    hours: remainingH,
    minutes: remainingM,
  })}`;
  if (landed) {
    progressText = t("flightLanded");
  } else if (preflight) {
    progressText = departsInLabel;
  }

  let recommendation = t("recommendationShort");
  if (remaining > 120) {
    recommendation = t("recommendationLong");
  } else if (remaining > 30) {
    recommendation = t("recommendationMid");
  }

  return (
    <View
      style={[styles.flightShell, { backgroundColor: `${theme.border}30` }]}
    >
      <AnimatedPressable
        accessibilityHint={t("stackEditFlight")}
        onPress={onEdit}
        scaleTo={0.99}
        style={[
          styles.flightCard,
          { backgroundColor: theme.accentSoft },
          Shadow.card,
        ]}
      >
        <View style={styles.flightHeader}>
          <Ionicons color={theme.tint} name="airplane" size={20} />
          <Text style={styles.flightTitle}>
            {flight.flightNumber ?? t("yourFlight")}
          </Text>
          <Ionicons
            accessibilityElementsHidden
            color={theme.mutedText}
            importantForAccessibility="no"
            name="create-outline"
            size={18}
          />
          <Pressable
            accessibilityLabel={t("a11yClearFlight")}
            hitSlop={10}
            onPress={onClear}
          >
            <Ionicons
              color={theme.mutedText}
              name="close-circle-outline"
              size={20}
            />
          </Pressable>
        </View>

        <View
          style={[styles.progressBar, { backgroundColor: theme.progressTrack }]}
        >
          <ProgressFill color={theme.tint} progress={progress} />
        </View>
        <Text style={[styles.progressLabel, { color: theme.mutedText }]}>
          {progressText}
        </Text>
        {!arrivalLocal && (
          <Text style={[styles.progressLabel, { color: theme.mutedText }]}>
            {t("arrivalTime", { time: arrivalTime })}
          </Text>
        )}
        {destination && destinationNow && arrivalLocal ? (
          <>
            <Text style={[styles.progressLabel, { color: theme.mutedText }]}>
              {t("destinationLocalTime", {
                city: getDestinationCity(destination, language),
                time: destinationNow,
              })}
            </Text>
            <Text style={[styles.progressLabel, { color: theme.mutedText }]}>
              {t("arrivalTimeLocal", { time: arrivalLocal })}
            </Text>
          </>
        ) : null}

        {landed ? null : (
          <View style={styles.recommendation}>
            <Ionicons color={theme.warning} name="bulb-outline" size={16} />
            <Text
              style={[styles.recommendationText, { color: theme.mutedText }]}
            >
              {recommendation}
            </Text>
          </View>
        )}

        {statusUrl ? (
          <Pressable
            accessibilityHint={t("flightStatusOnGoogleHint")}
            accessibilityLabel={t("flightStatusOnGoogle")}
            accessibilityRole="link"
            hitSlop={6}
            onPress={openFlightStatus}
            style={[styles.statusLink, { borderColor: theme.border }]}
          >
            <Ionicons color={theme.tint} name="globe-outline" size={16} />
            <Text style={[styles.statusLinkText, { color: theme.tint }]}>
              {t("flightStatusOnGoogle")}
            </Text>
            <Ionicons color={theme.tint} name="open-outline" size={14} />
          </Pressable>
        ) : null}
      </AnimatedPressable>
      {destination ? (
        <JetlagCard destination={destination} flight={flight} nowMs={nowMs} />
      ) : null}
    </View>
  );
}

function ProgressFill({
  progress,
  color,
}: {
  progress: number;
  color: string;
}) {
  // Plain percentage width: an animated percentage (Reanimated) rendered an
  // empty bar in release builds.
  return (
    <RNView
      style={{
        backgroundColor: color,
        borderRadius: 4,
        height: "100%",
        width: `${Math.round(progress * 100)}%`,
      }}
    />
  );
}

const styles = StyleSheet.create({
  addFlightCard: {
    alignItems: "center",
    borderRadius: Radius.xl,
    borderStyle: "dashed",
    borderWidth: 2,
    marginBottom: 6,
    padding: Spacing["2xl"],
  },
  addFlightSubtitle: { fontSize: 13, marginTop: 4, textAlign: "center" },
  addFlightTitle: { fontSize: 18, fontWeight: "700", marginTop: 12 },
  flightCard: { borderRadius: Radius.xl, padding: Spacing.xl },
  flightHeader: {
    alignItems: "center",
    backgroundColor: "transparent",
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  // Double-bezel: outer shell + inner core
  flightShell: {
    borderRadius: Radius.xl + 4,
    marginBottom: Spacing["2xl"],
    padding: 4,
  },
  flightTitle: { flex: 1, fontSize: 18, fontWeight: "700" },
  progressBar: {
    borderRadius: 4,
    height: 8,
    marginBottom: 8,
    overflow: "hidden",
  },
  progressLabel: { fontSize: 13 },
  recommendation: {
    alignItems: "center",
    backgroundColor: "transparent",
    flexDirection: "row",
    gap: 6,
    marginTop: 12,
  },
  recommendationText: { flex: 1, fontSize: 13 },
  statusLink: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    marginTop: 12,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  statusLinkText: { fontSize: 14, fontWeight: "600" },
});
