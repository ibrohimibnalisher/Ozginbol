import { useColorScheme } from "react-native";

// Same tokens as the website (apps/web/app/globals.css), so both feel like one product.
const light = {
  bg: "#f4f6fb",
  card: "#ffffff",
  card2: "#eef2f9",
  card3: "#e3e9f4",
  text: "#0b1530",
  muted: "#56627f",
  faint: "#8a94ad",
  border: "#e1e7f2",
  accent: "#14306e",
  accentStrong: "#0b1d4f",
  accentInk: "#ffffff",
  accentSoft: "#e8eefc",
  protein: "#3b82f6",
  fat: "#f59e0b",
  carbs: "#e0487a",
  water: "#0ea5e9",
  warn: "#c2410c",
  warnSoft: "#fff1e6",
  danger: "#dc2626",
  ok: "#16a34a",
  hero: "#0f2357",
  hero2: "#060e26",
  heroText: "#ffffff",
  heroMuted: "#aebbdb",
  heroAccent: "#8fb3ff",
  shadow: "#0b153018",
};

const dark: typeof light = {
  bg: "#050a19",
  card: "#0c1430",
  card2: "#111b3d",
  card3: "#18244c",
  text: "#eef2fc",
  muted: "#9aa7c7",
  faint: "#6a7699",
  border: "#1b2648",
  accent: "#8fb3ff",
  accentStrong: "#b8cdff",
  accentInk: "#050a19",
  accentSoft: "#16244d",
  protein: "#6aa6ff",
  fat: "#fbbf24",
  carbs: "#ff7aa5",
  water: "#38bdf8",
  warn: "#fb923c",
  warnSoft: "#2a1a0e",
  danger: "#f87171",
  ok: "#4ade80",
  hero: "#0f2357",
  hero2: "#040816",
  heroText: "#ffffff",
  heroMuted: "#aebbdb",
  heroAccent: "#8fb3ff",
  shadow: "#00000000",
};

export type Theme = typeof light & { dark: boolean };

export function useTheme(): Theme {
  const d = useColorScheme() === "dark";
  return { ...(d ? dark : light), dark: d };
}

export const radius = 22;
