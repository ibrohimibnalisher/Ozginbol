import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { parseNutritionLabel, parseNutritionLines, type LabelReading } from "@ozginbol/core";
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

/**
 * Reads the nutrition table on one image, on the phone (Google ML Kit on
 * Android, Apple Vision on iOS). Uses line positions when the app's own
 * module is there, so values printed apart from their names still match.
 */
export async function readLabelImage(uri: string): Promise<LabelReading | null> {
  if (LabelOcr) return parseNutritionLines(await LabelOcr.recognize(uri));
  const x = textExtractor();
  if (!x) return null;
  return parseNutritionLabel((await x.extractTextFromImage(uri)).join("\n"));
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
  return { reading: await readLabelImage(res.assets[0].uri) };
}

export type { PhotoSource };
