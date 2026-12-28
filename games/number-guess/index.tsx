import { useEffect, useRef, useState } from "react";
import { Pressable, View as RNView, StyleSheet } from "react-native";

import {
  A11yOverlayContent,
  A11yOverlayScope,
} from "@/components/A11yOverlayScope";
import GameControls from "@/components/GameControls";
import GameResult from "@/components/GameResult";
import { Text, View } from "@/components/Themed";
import { useColorScheme } from "@/components/useColorScheme";
import Colors from "@/constants/Colors";
import { Radius, Spacing } from "@/constants/Spacing";
import { FontSize, FontWeight, TextStyle } from "@/constants/Typography";
import { type LetterState, mergeKeyboard } from "@/games/word-guess/logic";
import { useDailyNumber, useDailySave } from "@/hooks/useDaily";
import { useGameDimensions } from "@/hooks/useGameDimensions";
import { useHaptic } from "@/hooks/useHaptic";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameStore } from "@/store/useGameStore";
import type { GameProgressUpdate } from "@/types/game";

import {
  ATTEMPTS,
  DAILY_DIGITS,
  DIGIT_OPTIONS,
  type DigitCount,
  dailySecret,
  direction,
  markGuess,
  pickSecret,
  scoreFor,
} from "./logic";

const GAME_ID = "number-guess";
/** Keeps big system fonts inside the fixed cells and keys. */
const CELL_FONT_SCALE = 1.3;
const KEY_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["⌫", "0", "ENTER"],
];
const KEY_H = 48;

type Phase = "menu" | "playing" | "over";

export default function NumberGuessGame() {
  const theme = Colors[useColorScheme()];
  const { t } = useTranslation();
  const haptic = useHaptic();
  const day = useDailyNumber();
  const { height, width } = useGameDimensions();
  const updateProgress = useGameStore((s) => s.updateProgress);

  const [phase, setPhase] = useState<Phase>("menu");
  const [digits, setDigits] = useState<DigitCount>(4);
  const [secret, setSecret] = useState("");
  const [guesses, setGuesses] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [keys, setKeys] = useState<Record<string, LetterState>>({});
  const [short, setShort] = useState(false);
  const [result, setResult] = useState<GameProgressUpdate | null>(null);
  const overTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (overTimer.current) {
      clearTimeout(overTimer.current);
      overTimer.current = null;
    }
  };
  useEffect(
    () => () => {
      if (overTimer.current) {
        clearTimeout(overTimer.current);
      }
    },
    []
  );

  const start = (count: DigitCount) => {
    clearTimer();
    haptic.tap();
    setDigits(count);
    setSecret(day === null ? pickSecret(count, Math.random) : dailySecret(day));
    setGuesses([]);
    setInput("");
    setKeys({});
    setShort(false);
    setResult(null);
    setPhase("playing");
  };

  useDailySave<string[]>(phase === "playing" ? guesses : null, (saved) => {
    if (day === null) {
      return;
    }
    const number = dailySecret(day);
    start(DAILY_DIGITS);
    setGuesses(saved);
    setKeys(
      saved.reduce<Record<string, LetterState>>(
        (known, guess) =>
          mergeKeyboard(known, markGuess(guess, number), [...guess]),
        {}
      )
    );
  });

  const won = guesses.at(-1) === secret && secret !== "";
  const done = won || guesses.length >= ATTEMPTS;
  const score = won ? scoreFor(digits, guesses.length - 1) : 0;

  const submit = () => {
    if (input.length < digits) {
      setShort(true);
      haptic.error();
      return;
    }
    const next = [...guesses, input];
    const right = input === secret;
    setGuesses(next);
    setKeys(mergeKeyboard(keys, markGuess(input, secret), [...input]));
    setInput("");
    if (!(right || next.length >= ATTEMPTS)) {
      haptic.tap();
      return;
    }
    if (right) {
      haptic.success();
    } else {
      haptic.error();
    }
    setResult(
      updateProgress(GAME_ID, right ? scoreFor(digits, next.length - 1) : 0, {
        won: right,
      })
    );
    clearTimer();
    overTimer.current = setTimeout(() => setPhase("over"), 900);
  };

  const press = (key: string) => {
    if (phase !== "playing" || done) {
      return;
    }
    setShort(false);
    if (key === "ENTER") {
      submit();
    } else if (key === "⌫") {
      setInput((v) => v.slice(0, -1));
    } else if (input.length < digits) {
      haptic.tap();
      setInput((v) => (v.length < digits ? v + key : v));
    }
  };

  const fill = (state: LetterState | undefined) => {
    switch (state) {
      case "correct":
        return { bg: theme.success, fg: theme.onSuccess };
      case "present":
        return { bg: theme.warning, fg: theme.onWarning };
      case "absent":
        return { bg: theme.surface, fg: theme.mutedText };
      default:
        return { bg: theme.card, fg: theme.text };
    }
  };

  if (phase === "menu") {
    const options = day === null ? DIGIT_OPTIONS : [DAILY_DIGITS];
    return (
      <View style={[styles.menu, { backgroundColor: theme.background }]}>
        <Text style={styles.title}>{t("gameNumberGuessName")}</Text>
        <Text style={[styles.desc, { color: theme.mutedText }]}>
          {t("gameNumberGuessDescription")}
        </Text>
        {options.map((count) => (
          <Pressable
            accessibilityRole="button"
            key={count}
            onPress={() => start(count)}
            style={[styles.option, { backgroundColor: theme.tint }]}
          >
            <Text style={[styles.optionText, { color: theme.onTint }]}>
              {t("ngDigits", { count })}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  }

  const keyboardH = KEY_ROWS.length * (KEY_H + Spacing.xs);
  const cell = Math.floor(
    Math.max(
      30,
      Math.min(
        60,
        (width - Spacing.lg * 2 - 40 - digits * Spacing.xs) / digits,
        (height - keyboardH - 290) / ATTEMPTS
      )
    )
  );

  const row = (index: number) => {
    const guess = guesses[index];
    const text = guess ?? (index === guesses.length ? input : "");
    const states = guess ? markGuess(guess, secret) : [];
    const dir = guess ? direction(guess, secret) : "equal";
    return (
      <RNView key={index} style={styles.row}>
        {Array.from({ length: digits }, (_, i) => {
          const c = fill(states[i]);
          return (
            <RNView
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed cells
              key={i}
              style={[
                styles.cell,
                {
                  backgroundColor: c.bg,
                  borderColor:
                    text[i] !== undefined && !guess ? theme.tint : theme.border,
                  height: cell,
                  width: cell,
                },
              ]}
            >
              <Text
                maxFontSizeMultiplier={CELL_FONT_SCALE}
                style={[
                  styles.cellText,
                  { color: c.fg, fontSize: Math.floor(cell * 0.48) },
                ]}
              >
                {text[i] ?? ""}
              </Text>
            </RNView>
          );
        })}
        <Text
          accessibilityLabel={
            dir === "equal"
              ? undefined
              : t(dir === "higher" ? "ngHigher" : "ngLower")
          }
          maxFontSizeMultiplier={CELL_FONT_SCALE}
          style={[styles.arrow, { color: theme.tint }]}
        >
          {{ equal: "", higher: "▲", lower: "▼" }[dir]}
        </Text>
      </RNView>
    );
  };

  let hint = t("ngArrows");
  if (short) {
    hint = t("ngTypeNumber");
  }

  return (
    <A11yOverlayScope>
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        <A11yOverlayContent style={styles.content}>
          <RNView style={styles.controls}>
            <GameControls hidePause onReset={() => start(digits)} />
          </RNView>
          <RNView style={styles.grid}>
            {Array.from({ length: ATTEMPTS }, (_, i) => row(i))}
          </RNView>
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.hint,
              { color: short ? theme.danger : theme.mutedText },
            ]}
          >
            {hint}
          </Text>
          <RNView style={styles.keyboard}>
            {KEY_ROWS.map((keyRow) => (
              <RNView key={keyRow[0]} style={styles.keyRow}>
                {keyRow.map((key) => {
                  const enter = key === "ENTER";
                  const label = enter ? "✓" : key;
                  const c = enter
                    ? { bg: theme.tint, fg: theme.onTint }
                    : fill(keys[key]);
                  return (
                    <Pressable
                      accessibilityLabel={key}
                      accessibilityRole="button"
                      key={key}
                      onPress={() => press(key)}
                      style={[
                        styles.key,
                        { backgroundColor: c.bg, borderColor: theme.border },
                      ]}
                    >
                      <Text
                        maxFontSizeMultiplier={CELL_FONT_SCALE}
                        style={[styles.keyText, { color: c.fg }]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </RNView>
            ))}
          </RNView>
        </A11yOverlayContent>
        {phase === "over" && result ? (
          <GameResult
            best={result.best}
            isNewBest={result.isNewBest}
            last={result.previousLast}
            onPlayAgain={() => start(digits)}
            score={score}
            streak={result.currentStreak > 0 ? result.currentStreak : undefined}
            subtitle={
              won
                ? `${guesses.length}/${ATTEMPTS}`
                : t("ngCorrectNumber", { number: secret })
            }
            title={t("gameNumberGuessName")}
          />
        ) : null}
      </View>
    </A11yOverlayScope>
  );
}

const styles = StyleSheet.create({
  arrow: {
    fontSize: FontSize.xl,
    fontWeight: FontWeight.black,
    textAlign: "center",
    width: 32,
  },
  cell: {
    alignItems: "center",
    borderRadius: Radius.sm,
    borderWidth: 2,
    justifyContent: "center",
  },
  cellText: { fontWeight: FontWeight.black, textAlign: "center" },
  content: {
    flex: 1,
    justifyContent: "space-between",
    padding: Spacing.lg,
    paddingTop: Spacing.sm,
  },
  controls: { alignItems: "flex-end" },
  desc: { ...TextStyle.hint, lineHeight: 20, textAlign: "center" },
  grid: { alignItems: "center", gap: Spacing.xs },
  hint: { ...TextStyle.hint, minHeight: 20, textAlign: "center" },
  key: {
    alignItems: "center",
    borderRadius: Radius.sm,
    borderWidth: 1,
    flex: 1,
    height: KEY_H,
    justifyContent: "center",
  },
  keyboard: {
    alignSelf: "center",
    gap: Spacing.xs,
    maxWidth: 360,
    width: "100%",
  },
  keyRow: { flexDirection: "row", gap: Spacing.xs },
  keyText: { fontSize: FontSize.xl, fontWeight: FontWeight.bold },
  menu: {
    alignItems: "center",
    flex: 1,
    gap: Spacing.md,
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
  },
  option: {
    alignItems: "center",
    alignSelf: "stretch",
    borderRadius: Radius.button,
    paddingVertical: Spacing.md + 2,
  },
  optionText: { ...TextStyle.buttonSecondary },
  root: { flex: 1 },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.xs,
    // Same width on both sides of the cells keeps the grid centred.
    paddingLeft: 32,
  },
  title: {
    fontSize: FontSize["3xl"],
    fontWeight: FontWeight.black,
    textAlign: "center",
  },
});
