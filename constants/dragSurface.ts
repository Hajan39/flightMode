import { Platform, type ViewStyle } from "react-native";

/**
 * Style of every surface a game drags, swipes or pinches on. On the web it
 * turns off the browser's own gestures there: Safari could otherwise take over
 * a drag (scroll, page zoom, text selection) and cancel it. No-op on phones'
 * native apps.
 */
export const dragSurface: ViewStyle =
  Platform.OS === "web"
    ? ({ touchAction: "none", userSelect: "none" } as ViewStyle)
    : {};
