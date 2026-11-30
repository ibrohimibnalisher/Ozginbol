import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { countLabelNames, parseNutritionLabel, parseNutritionLines, type LabelReading, type OcrLine } from "@ozginbol/core";
import { LabelOcr } from "../modules/label-ocr";
import type { PhotoSource } from "./photos";

function textExtractor(): typeof import("expo-text-extractor") | null {
  try {
    const m = require("expo-text-extractor") as typeof import("expo-text-extractor");
    return m.isSupported ? m : null;
  } catch {
    return null;
  }
}

/** True where on-device text recognition exists (Android and iOS builds, not web). */
export function canReadLabels(): boolean {
  if (Platform.OS === "web") return false;
  return LabelOcr !== null || textExtractor() !== null;
}

export type ImageReading = {
  reading: LabelReading | null;
  /** How many of the names protein, fat, carbs were seen, with or without values. */
  names: number;
};

const macros = (r: LabelReading | null) => (r ? [r.protein, r.fat, r.carbs].filter((v) => v !== undefined).length : 0);

function fromLines(lines: OcrLine[]): ImageReading {
  return { reading: parseNutritionLines(lines), names: countLabelNames(lines.map((l) => l.text).join("\n")) };
}

/**
 * Reads the nutrition table on one image, on the phone (Google ML Kit on
 * Android, Apple Vision on iOS). Uses line positions when the app's own
 * module is there, so values printed apart from their names still match.
 * A label photographed sideways (its lines come out taller than wide) is
 * read again turned by 90° both ways, and the better reading wins.
 */
export async function readLabelImage(uri: string): Promise<ImageReading> {
  if (LabelOcr) {
    const lines = await LabelOcr.recognize(uri, 0);
    let best = fromLines(lines);
    if (macros(best.reading) === 3) return best;
    const tall = lines.filter((l) => l.h > l.w * 1.5).length;
    if (lines.length === 0 || tall * 2 >= lines.length) {
      for (const rot of [90, 270]) {
        const r = fromLines(await LabelOcr.recognize(uri, rot));
        if (macros(r.reading) > macros(best.reading) || (macros(r.reading) === macros(best.reading) && r.names > best.names)) best = r;
        if (macros(best.reading) === 3) break;
      }
    }
    return best;
  }
  const x = textExtractor();
  if (!x) return { reading: null, names: 0 };
  const text = (await x.extractTextFromImage(uri)).join("\n");
  return { reading: parseNutritionLabel(text), names: countLabelNames(text) };
}

/** Deletes a temporary camera frame; failures don't matter. */
export function dropImage(uri: string) {
  if (Platform.OS !== "web") void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

export type LabelResult = { reading: LabelReading | null } | "denied" | "cancelled";

/** Reads a label from a photo in the gallery, whole, with no cropping step. */
export async function readLabelFromGallery(): Promise<LabelResult> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
  if (res.canceled || !res.assets[0]) return "cancelled";
  return { reading: (await readLabelImage(res.assets[0].uri)).reading };
}

export type { PhotoSource };
