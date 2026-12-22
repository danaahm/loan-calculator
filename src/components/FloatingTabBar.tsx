import { useEffect, useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { useTheme } from "../theme/ThemeProvider";
import { type ThemeColors } from "../theme/tokens";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
}

interface FloatingTabBarProps<T extends string> {
  tabs: TabItem<T>[];
  active: T;
  onSelect: (id: T) => void;
  bottomInset: number;
}

const HEIGHT = 64;
const PADDING = 6;
const SIDE_MARGIN = 16;
const MAX_WIDTH = 440;

/**
 * How far the bar floats above the bottom edge. On an iPhone it sits over the
 * home-indicator area, as the system's own bar does. On Android it clears the
 * three navigation buttons (a tall inset) or rests just above the gesture bar.
 */
const barBottom = (inset: number): number => {
  if (Platform.OS === "ios") {
    return inset > 0 ? Math.max(inset - 14, 8) : 8;
  }
  return inset >= 40 ? inset + 4 : Math.max(inset - 4, 8);
};

/** How much of the bottom of the screen the bar covers, so pages can clear it. */
export const floatingTabBarSpace = (bottomInset: number): number =>
  barBottom(bottomInset) + HEIGHT;

/** Real Liquid Glass needs iOS 26; everything else gets a frosted or solid bar. */
const liquidGlass = Platform.OS === "ios" && isLiquidGlassAvailable();

/** Android moves the bar up with the keyboard, where it would cover the form. */
const useKeyboardUp = (): boolean => {
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "android") {
      return;
    }
    const show = Keyboard.addListener("keyboardDidShow", () => setUp(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
};

/**
 * The main navigation: a glass capsule floating over the page, with a pill
 * that slides to the chosen tab.
 */
export const FloatingTabBar = <T extends string>({
  tabs,
  active,
  onSelect,
  bottomInset,
}: FloatingTabBarProps<T>) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const keyboardUp = useKeyboardUp();
  const barWidth = Math.min(width - SIDE_MARGIN * 2, MAX_WIDTH);
  const slot = (barWidth - PADDING * 2) / tabs.length;
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === active)
  );

  const pillX = useSharedValue(activeIndex * slot);
  useEffect(() => {
    pillX.value = withSpring(activeIndex * slot, {
      damping: 20,
      stiffness: 220,
      mass: 0.8,
    });
  }, [activeIndex, pillX, slot]);
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
  }));

  if (keyboardUp) {
    return null;
  }

  const items = (
    <>
      <Animated.View
        pointerEvents="none"
        style={[styles.pill, { width: slot }, pillStyle]}
      />
      {tabs.map((tab) => {
        const selected = tab.id === active;
        const tint = selected ? colors.accentTextStrong : colors.textSecondary;
        return (
          <Pressable
            key={tab.id}
            onPress={() => onSelect(tab.id)}
            style={({ pressed }) => [styles.tab, { width: slot }, pressed && styles.pressed]}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
          >
            <Ionicons name={selected ? tab.iconActive : tab.icon} size={22} color={tint} />
            <Text
              style={[styles.label, { color: tint }, selected && styles.labelSelected]}
              numberOfLines={1}
              // The bar has a fixed height, so very large text cannot grow in it.
              maxFontSizeMultiplier={1.3}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </>
  );

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: barBottom(bottomInset) }]}
    >
      {liquidGlass ? (
        <GlassView
          glassEffectStyle="regular"
          style={[styles.bar, { width: barWidth }]}
          accessibilityRole="tablist"
        >
          {items}
        </GlassView>
      ) : (
        <View
          style={[styles.bar, styles.barFallback, { width: barWidth }]}
          accessibilityRole="tablist"
        >
          {items}
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: {
      position: "absolute",
      left: 0,
      right: 0,
      alignItems: "center",
    },
    bar: {
      height: HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: PADDING,
      borderRadius: 999,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.glassBorder,
      boxShadow: `0 10px 30px -10px ${colors.glassShadow}, 0 2px 8px ${colors.glassShadow}`,
    },
    barFallback:
      Platform.OS === "web"
        ? ({
            backgroundColor: colors.glass,
            backdropFilter: "blur(20px) saturate(180%)",
          } as ViewStyle)
        : // Without a blur behind it a see-through bar is hard to read, so this
          // one is nearly solid.
          { backgroundColor: colors.glassSolid },
    pill: {
      position: "absolute",
      left: PADDING,
      top: PADDING,
      bottom: PADDING,
      borderRadius: 999,
      backgroundColor: colors.primarySoft,
    },
    tab: {
      height: HEIGHT - PADDING * 2,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
    },
    pressed: {
      opacity: 0.7,
    },
    label: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: "600",
    },
    labelSelected: {
      fontWeight: "800",
    },
  });
