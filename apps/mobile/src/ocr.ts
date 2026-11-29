import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { parseNutritionLabel, type LabelReading } from "@ozginbol/core";
import type { PhotoSource } from "./photos";

/** True where on-device text recognition exists (Android and iOS builds, not web). */
export function canReadLabels(): boolean {
  if (Platform.OS === "web") return false;
  try {
    return require("expo-text-extractor").isSupported === true;
  } catch {
    return false;
  }
}

export type LabelResult = { reading: LabelReading | null; text: string } | "denied" | "cancelled";

/**
 * Photographs a nutrition label and reads it on the phone (Google ML Kit
 * on Android, Apple Vision on iOS). Nothing is uploaded and the photo is
 * not kept.
 */
export async function readLabelPhoto(from: PhotoSource): Promise<LabelResult> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, allowsEditing: true };
  if (from === "camera") {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) return "denied";
  }
  const res = from === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets[0]) return "cancelled";
  const { extractTextFromImage } = require("expo-text-extractor") as typeof import("expo-text-extractor");
  const lines = await extractTextFromImage(res.assets[0].uri);
  const text = lines.join("\n");
  return { reading: parseNutritionLabel(text), text };
}
