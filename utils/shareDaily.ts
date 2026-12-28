import { Share } from "react-native";

/** Opens the share sheet with the result of a daily game. */
export function shareDaily(message: string): void {
  // Closed, or no share sheet in this browser.
  Share.share({ message }).catch(() => undefined);
}
