import {
  type ComponentRef,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  type GestureResponderEvent,
  Platform,
  View as RNView,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useGameDimensions } from "@/hooks/useGameDimensions";

import {
  type ActiveTouches,
  type TouchAction,
  type TouchPhase,
  type TouchPoint,
  type TouchTarget,
  trackTouches,
} from "./logic";

/**
 * Multi-touch input for Split Duel. React Native has a single JS touch
 * responder, so two `Pressable`s can never be pressed at the same time. Here
 * one view covers both panes, reads the raw touch events (which are not
 * subject to responder negotiation) and hit-tests every finger itself.
 */

type ViewRef = RefObject<ComponentRef<typeof RNView> | null>;
type TargetInfo = Omit<TouchTarget, "rect">;

const isWeb = Platform.OS === "web";
const ACTIVATE = [{ name: "activate" }];
const MOUSE_ID = "mouse";
/** Browsers emulate mouse events right after a touch; those are duplicates. */
const EMULATED_MOUSE_MS = 1000;

function createTouchRegistry() {
  const views = new Map<string, { info: TargetInfo; ref: ViewRef }>();
  const targets = new Map<string, TouchTarget>();
  let active: ActiveTouches = new Map();

  const measure = (id: string) => {
    const view = views.get(id);
    view?.ref.current?.measureInWindow((x, y, width, height) => {
      // The callback may arrive after the target is gone.
      if (views.get(id) === view) {
        targets.set(id, { ...view.info, rect: { height, width, x, y } });
      }
    });
  };

  return {
    handle: (phase: TouchPhase, changed: Iterable<TouchPoint>) => {
      const result = trackTouches(active, phase, changed, targets.values());
      ({ active } = result);
      return result.actions;
    },
    measure,
    measureAll: () => {
      for (const id of views.keys()) {
        measure(id);
      }
    },
    register: (info: TargetInfo, ref: ViewRef) => {
      views.set(info.id, { info, ref });
      measure(info.id);
      return () => {
        views.delete(info.id);
        targets.delete(info.id);
        // A finger still resting on a removed target must not act later.
        active = new Map([...active].filter(([, t]) => t.id !== info.id));
      };
    },
  };
}

const TouchRegistryContext = createContext<ReturnType<
  typeof createTouchRegistry
> | null>(null);

/**
 * `pointerEvents` for the panes. "none" makes the touch area itself the native
 * target of every finger: it outlives the rounds, whereas a touch that began
 * on a control loses all later events once that control unmounts (on Android
 * the other player's touches too, as they go to the first finger's view).
 * TalkBack's explore-by-touch skips "none" subtrees, hence the exception.
 */
export function usePanePointerEvents(): "none" | "auto" {
  const [screenReader, setScreenReader] = useState(false);
  useEffect(() => {
    if (isWeb) {
      return; // Browsers cannot tell; assistive tech clicks the element itself.
    }
    let mounted = true;
    AccessibilityInfo.isScreenReaderEnabled().then((on) => {
      if (mounted && on) {
        setScreenReader(true);
      }
    });
    const sub = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      setScreenReader
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return screenReader ? "auto" : "none";
}

export function DuelTouchArea({
  children,
  onAction,
  style,
}: {
  children: ReactNode;
  onAction: (action: TouchAction) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const [registry] = useState(createTouchRegistry);
  const lastTouchAt = useRef(0);
  // Subscribes to size changes, so the effect below re-measures after them.
  useGameDimensions();
  useEffect(() => {
    registry.measureAll();
  });

  const dispatch = (phase: TouchPhase, changed: Iterable<TouchPoint>) => {
    for (const action of registry.handle(phase, changed)) {
      onAction(action);
    }
  };
  const onTouch = (phase: TouchPhase) => (e: GestureResponderEvent) => {
    lastTouchAt.current = Date.now();
    dispatch(phase, Array.from(e.nativeEvent.changedTouches));
  };
  const onMouse =
    (phase: TouchPhase) =>
    ({ nativeEvent }: { nativeEvent: { pageX: number; pageY: number } }) => {
      if (Date.now() - lastTouchAt.current > EMULATED_MOUSE_MS) {
        const { pageX, pageY } = nativeEvent;
        dispatch(phase, [{ identifier: MOUSE_ID, pageX, pageY }]);
      }
    };
  // Desktop browsers have no touch events.
  const mouseProps = isWeb
    ? {
        onMouseDown: onMouse("start"),
        onMouseLeave: onMouse("cancel"),
        onMouseUp: onMouse("end"),
      }
    : undefined;

  return (
    <TouchRegistryContext.Provider value={registry}>
      <RNView
        {...mouseProps}
        collapsable={false}
        onLayout={registry.measureAll}
        onTouchCancel={onTouch("cancel")}
        onTouchEnd={onTouch("end")}
        onTouchStart={onTouch("start")}
        style={[NO_SELECT, style]}
      >
        {children}
      </RNView>
    </TouchRegistryContext.Provider>
  );
}

/**
 * A control inside a `DuelTouchArea`. Fingers are handled by the area;
 * `onActivate` is the screen-reader path, which produces no touch events:
 * VoiceOver calls `onAccessibilityTap`, TalkBack the "activate" action.
 */
export function TouchTargetView({
  action,
  children,
  label,
  onActivate,
  payload,
  seat,
  style,
}: Pick<TouchTarget, "action" | "payload" | "seat"> & {
  children: ReactNode;
  label: string;
  onActivate: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const registry = useContext(TouchRegistryContext);
  const ref = useRef<ComponentRef<typeof RNView>>(null);
  const id = `${seat}-${action}-${payload ?? ""}`;

  useEffect(
    () => registry?.register({ action, id, payload, seat }, ref),
    [registry, action, id, payload, seat]
  );
  const webProps = isWeb ? { onClick: onActivate } : undefined;

  return (
    <RNView
      {...webProps}
      accessibilityActions={ACTIVATE}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessible
      collapsable={false}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "activate") {
          onActivate();
        }
      }}
      onAccessibilityTap={onActivate}
      onLayout={() => registry?.measure(id)}
      ref={ref}
      style={style}
    >
      {children}
    </RNView>
  );
}

/** Web: a long hold must not start a text selection (it cancels the touch). */
const NO_SELECT: object | undefined = isWeb
  ? { userSelect: "none" }
  : undefined;
