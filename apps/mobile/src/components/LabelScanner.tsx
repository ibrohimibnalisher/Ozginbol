import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { combineReadings, type LabelReading } from "@ozginbol/core";
import { dropImage, readLabelImage } from "../ocr";
import { useT } from "../store";
import { useTheme } from "../theme";
import { Button, Muted } from "./ui";

const FRAME_GAP_MS = 350;
const GIVE_UP_FRAMES = 40;

/**
 * Live label reading: point the camera at the nutrition table and keep it
 * still. Frames are read on the phone one after another; a value counts
 * once two frames agree, and the scanner closes by itself as soon as
 * protein, fat and carbs are all confirmed. Calories are then worked out
 * from them. Nothing is cropped, marked or saved.
 */
export default function LabelScanner({ visible, onDone, onCancel }: { visible: boolean; onDone: (r: LabelReading) => void; onCancel: () => void }) {
  const t = useTheme();
  const { tr } = useT();
  const [permission, requestPermission] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState<string | undefined>(undefined);
  const [seen, setSeen] = useState<LabelReading[]>([]);
  const [frames, setFrames] = useState(0);
  const [namesOnly, setNamesOnly] = useState(0);
  const live = useRef(false);

  const best = combineReadings(seen, true);
  const sure = combineReadings(seen);

  useEffect(() => {
    if (!visible) {
      live.current = false;
      setSeen([]);
      setFrames(0);
      setNamesOnly(0);
      setReady(false);
      return;
    }
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [visible, permission?.granted]);

  useEffect(() => {
    if (!visible || !ready) return;
    live.current = true;
    const all: LabelReading[] = [];
    let n = 0;
    const loop = async () => {
      while (live.current) {
        try {
          const pic = await cam.current?.takePictureAsync({ quality: 0.8, shutterSound: false, skipProcessing: false });
          if (!pic || !live.current) break;
          const got = await readLabelImage(pic.uri).catch(() => null);
          dropImage(pic.uri);
          n += 1;
          setFrames(n);
          const r = got?.reading ?? null;
          const values = r ? [r.protein, r.fat, r.carbs].filter((v) => v !== undefined).length : 0;
          // Names in view without their numbers: the value column is out of the frame.
          if (got && got.names >= 2 && values === 0) setNamesOnly((c) => c + 1);
          else if (values > 0) setNamesOnly(0);
          if (r) {
            all.push(r);
            setSeen([...all]);
            const c = combineReadings(all);
            if (c && c.protein !== undefined && c.fat !== undefined && c.carbs !== undefined) {
              live.current = false;
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
              onDone(c);
              break;
            }
          }
        } catch {
          // A frame can fail while the camera refocuses; try the next one.
        }
        await new Promise((res) => setTimeout(res, FRAME_GAP_MS));
      }
    };
    void loop();
    return () => {
      live.current = false;
    };
  }, [visible, ready]);

  // Full-resolution frames are slow to read; about 1920 px is sharp enough for label print.
  const onReady = async () => {
    try {
      const sizes = (await cam.current?.getAvailablePictureSizesAsync()) ?? [];
      const parsed = sizes.map((s) => ({ s, w: Math.max(...s.split("x").map(Number)) })).filter((p) => Number.isFinite(p.w));
      const pick = parsed.filter((p) => p.w >= 1600).sort((a, b) => a.w - b.w)[0] ?? parsed.sort((a, b) => b.w - a.w)[0];
      if (pick) setSize(pick.s);
    } catch {
      // Keep the default size.
    }
    setReady(true);
  };

  const close = () => {
    live.current = false;
    onCancel();
  };
  const useWhatWeHave = () => {
    if (!best) return;
    live.current = false;
    onDone(best);
  };

  const cell = (label: string, v: number | undefined, confirmed: boolean, color: string) => (
    <View style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 14, backgroundColor: confirmed ? "#ffffff" : "#ffffff22" }}>
      <Text style={{ color: confirmed ? color : "#ffffff", fontSize: 20, fontWeight: "800" }}>{v === undefined ? "—" : String(v).replace(".", ",")}</Text>
      <Text style={{ color: confirmed ? "#0b1530" : "#ffffffcc", fontSize: 12, fontWeight: "600" }}>{tr(label)}</Text>
    </View>
  );

  const fromMacros = best && best.protein !== undefined && best.fat !== undefined && best.carbs !== undefined ? Math.round(4 * best.protein + 9 * best.fat + 4 * best.carbs) : null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        {!permission ? null : !permission.granted ? (
          <View style={{ flex: 1, padding: 24, justifyContent: "center", gap: 14, backgroundColor: t.bg }}>
            <Text style={{ color: t.text, fontSize: 18, fontWeight: "700" }}>{tr("Kameraga ruxsat kerak")}</Text>
            <Muted>{tr("Yorliqni o'qish uchun kamera ishlatiladi. Rasm telefonda o'qiladi va saqlanmaydi.")}</Muted>
            <Button title={tr("Ruxsat berish")} onPress={requestPermission} />
            <Button kind="ghost" title={tr("Bekor qilish")} onPress={close} />
          </View>
        ) : (
          <>
            <CameraView ref={cam} style={{ flex: 1 }} facing="back" autofocus="on" animateShutter={false} pictureSize={size} onCameraReady={() => void onReady()} />
            <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: 56, paddingHorizontal: 20, alignItems: "center" }}>
              <View style={{ backgroundColor: "#060e26cc", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 }}>
                <Text style={{ color: "#fff", fontSize: 15, fontWeight: "700", textAlign: "center" }}>{tr("Oziqaviy qiymat jadvaliga tuting")}</Text>
                <Text style={{ color: "#c9d5f2", fontSize: 12.5, textAlign: "center", marginTop: 2 }}>{tr("Telefonni qimirlatmang, raqamlar o'zi o'qiladi")}</Text>
              </View>
            </View>
            <View pointerEvents="none" style={{ position: "absolute", top: "22%", left: "7%", right: "7%", bottom: "38%", borderRadius: 22, borderWidth: 2, borderColor: "#ffffffaa" }} />
            <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 34, gap: 12, backgroundColor: "#060e26e6", borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {!sure || sure.protein === undefined || sure.fat === undefined || sure.carbs === undefined ? <ActivityIndicator color="#8fb3ff" size="small" /> : null}
                <Text style={{ color: "#fff", fontSize: 14, fontWeight: "600", flex: 1 }}>
                  {frames === 0 ? tr("Kamera tayyorlanmoqda...") : best ? tr("O'qilmoqda... topilganlari oq bo'lib qoladi") : tr("Jadval qidirilmoqda...")}
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {cell("Oqsil", best?.protein, sure?.protein !== undefined, t.protein)}
                {cell("Yog'", best?.fat, sure?.fat !== undefined, t.fat)}
                {cell("Uglevod", best?.carbs, sure?.carbs !== undefined, t.carbs)}
              </View>
              {best?.kcal !== undefined ? (
                <Text style={{ color: "#8fb3ff", fontSize: 13.5, fontWeight: "700", textAlign: "center" }}>{tr("{k} kkal (yorliqda yozilgan)", { k: best.kcal })}</Text>
              ) : fromMacros !== null ? (
                <Text style={{ color: "#8fb3ff", fontSize: 13.5, fontWeight: "700", textAlign: "center" }}>{tr("≈ {k} kkal (oqsil, yog', uglevoddan hisoblandi)", { k: fromMacros })}</Text>
              ) : null}
              {namesOnly >= 3 && (
                <Text style={{ color: "#ffd2b3", fontSize: 13, fontWeight: "600", textAlign: "center" }}>
                  {tr("Nomlar ko'rinyapti, lekin raqamlar kadrga sig'madi. Telefonni biroz uzoqroq tuting, jadval to'liq ko'rinsin.")}
                </Text>
              )}
              {frames >= GIVE_UP_FRAMES && !best && namesOnly < 3 && (
                <Text style={{ color: "#ffd2b3", fontSize: 13, textAlign: "center" }}>{tr("Jadval topilmadi. Yaqinroq va yorug'roq joyda tuting yoki raqamlarni qo'lda yozing.")}</Text>
              )}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable onPress={close} style={{ flex: 1, alignItems: "center", paddingVertical: 14, borderRadius: 14, backgroundColor: "#ffffff1f" }}>
                  <Text style={{ color: "#fff", fontWeight: "700" }}>{tr("Bekor qilish")}</Text>
                </Pressable>
                <Pressable
                  onPress={useWhatWeHave}
                  disabled={!best}
                  style={{ flex: 1.4, alignItems: "center", paddingVertical: 14, borderRadius: 14, backgroundColor: best ? "#ffffff" : "#ffffff33" }}
                >
                  <Text style={{ color: best ? "#0b1530" : "#ffffff88", fontWeight: "800" }}>{tr("Shularni olish")}</Text>
                </Pressable>
              </View>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}
