import { createContext, useContext } from "react";
import { useColorScheme } from "react-native";

export type ThemeMode = "dark" | "light" | "system";

// Night blue: deep navy surfaces, one bright blue for actions, and a
// colour per macro that is the same on every screen (protein green,
// fat amber, carbs violet, water cyan).
const dark = {
  bg: "#060a14",
  card: "#0e1525",
  card2: "#151e33",
  card3: "#1c2741",
  text: "#f1f5ff",
  muted: "#9aa6c3",
  faint: "#5f6b88",
  border: "#1c2640",
  accent: "#2f6bff",
  accent2: "#4d8bff",
  accentStrong: "#7aa6ff",
  accentInk: "#ffffff",
  accentSoft: "#14224a",
  protein: "#34d399",
  fat: "#f5a524",
  carbs: "#c084fc",
  water: "#38bdf8",
  warn: "#fb923c",
  warnSoft: "#2a1a0e",
  danger: "#f87171",
  ok: "#34d399",
  okSoft: "#0f2a22",
  hero: "#0e1525",
  hero2: "#060a14",
  heroText: "#ffffff",
  heroMuted: "#9aa6c3",
  heroAccent: "#7aa6ff",
  shadow: "#00000000",
  overlay: "#000000b3",
};

const light: typeof dark = {
  bg: "#f3f5fa",
  card: "#ffffff",
  card2: "#eef1f8",
  card3: "#e2e8f4",
  text: "#0b1530",
  muted: "#56627f",
  faint: "#8a94ad",
  border: "#e1e7f2",
  accent: "#2459e6",
  accent2: "#3b74ff",
  accentStrong: "#1a44b8",
  accentInk: "#ffffff",
  accentSoft: "#e6edfd",
  protein: "#10a37f",
  fat: "#e08a00",
  carbs: "#9b5de5",
  water: "#0ea5e9",
  warn: "#c2410c",
  warnSoft: "#fff1e6",
  danger: "#dc2626",
  ok: "#16a34a",
  okSoft: "#e7f7ee",
  hero: "#ffffff",
  hero2: "#f3f5fa",
  heroText: "#0b1530",
  heroMuted: "#56627f",
  heroAccent: "#2459e6",
  shadow: "#0b153018",
  overlay: "#0b153080",
};

export type Theme = typeof dark & { dark: boolean };

/** The theme chosen in Settings; dark (night blue) unless the user picks otherwise. */
export const ThemeModeContext = createContext<ThemeMode>("dark");

export function useTheme(): Theme {
  const mode = useContext(ThemeModeContext);
  const system = useColorScheme();
  const d = mode === "system" ? system !== "light" : mode === "dark";
  return { ...(d ? dark : light), dark: d };
}

export const radius = 22;
