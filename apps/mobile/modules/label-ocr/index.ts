import { requireOptionalNativeModule } from "expo";
import type { OcrLine } from "@ozginbol/core";

type LabelOcr = { recognize(uri: string, rotation: number): Promise<OcrLine[]> };

/** The app's own ML Kit module (Android). Null on web, iOS and in Expo Go. */
export const LabelOcr = requireOptionalNativeModule<LabelOcr>("LabelOcr");
