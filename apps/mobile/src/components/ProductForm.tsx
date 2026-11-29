import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import type { Food, LabelReading } from "@ozginbol/core";
import { createCustomFood } from "@ozginbol/core";
import { canReadLabels, readLabelFromGallery } from "../ocr";
import LabelScanner from "./LabelScanner";
import { useT } from "../store";
import { useTheme } from "../theme";
import { Button, Card, Chip, Icon, Input, Muted, Row } from "./ui";

type Vals = { kcal: string; protein: string; fat: string; carbs: string; portion: string };
const EMPTY: Vals = { kcal: "", protein: "", fat: "", carbs: "", portion: "" };
const n = (s: string) => (s.trim() === "" ? NaN : parseFloat(s.replace(",", ".")));
const s1 = (x: number | undefined) => (x === undefined ? "" : String(x));

/**
 * A packaged product from its label: photograph the nutrition table and the
 * numbers fill in, or type them. Calories are computed from protein, fat and
 * carbs when the label has none. A scanned barcode is kept with the product.
 */
export default function ProductForm({ barcode, onSaved, autoPhoto }: { barcode?: string; onSaved: (food: Food) => void; autoPhoto?: boolean }) {
  const t = useTheme();
  const { tr } = useT();
  const [name, setName] = useState("");
  const [per, setPer] = useState<"100" | "portion">("100");
  const [v, setV] = useState<Vals>(EMPTY);
  const [reading, setReading] = useState<LabelReading | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const ocr = canReadLabels();

  const macros = { protein: n(v.protein), fat: n(v.fat), carbs: n(v.carbs) };
  const computed = [macros.protein, macros.fat, macros.carbs].every(Number.isFinite) ? Math.round(4 * macros.protein + 9 * macros.fat + 4 * macros.carbs) : null;
  const kcal = Number.isFinite(n(v.kcal)) ? n(v.kcal) : computed;
  const mismatch = computed !== null && Number.isFinite(n(v.kcal)) && Math.abs(computed - n(v.kcal)) > Math.max(15, n(v.kcal) * 0.15);

  const [live, setLive] = useState(false);

  const apply = (x: LabelReading) => {
    setReading(x);
    setPer(x.per);
    // Calories come from protein, fat and carbs; the label's own number is only a cross-check.
    const kcalOk = x.kcal !== undefined && (x.kcalFromMacros === undefined || Math.abs(x.kcal - x.kcalFromMacros) <= Math.max(15, x.kcal * 0.15));
    setV((old) => ({
      kcal: kcalOk && x.kcalFromMacros === undefined ? s1(x.kcal) : "",
      protein: s1(x.protein),
      fat: s1(x.fat),
      carbs: s1(x.carbs),
      portion: x.portionGrams ? String(x.portionGrams) : old.portion,
    }));
    const missing = [x.protein === undefined && tr("oqsil"), x.fat === undefined && tr("yog'"), x.carbs === undefined && tr("uglevod")].filter(Boolean);
    setMsg(missing.length ? tr("O'qilmadi: {m}. Shu raqamni qo'lda yozing.", { m: missing.join(", ") }) : null);
  };

  const fromGallery = async () => {
    setMsg(null);
    setBusy(true);
    try {
      const r = await readLabelFromGallery();
      if (r === "denied" || r === "cancelled") return;
      if (!r.reading) return setMsg(tr("Yorliqdan qiymatlarni o'qib bo'lmadi. Jadvalni yaqinroqdan, yorug' joyda oling yoki raqamlarni qo'lda yozing."));
      apply(r.reading);
    } catch {
      setMsg(tr("Yorliqni o'qib bo'lmadi. Raqamlarni qo'lda yozing."));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (autoPhoto && ocr && !started) {
      setStarted(true);
      setLive(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPhoto]);

  const save = () => {
    try {
      if (kcal === null || !Number.isFinite(kcal)) throw new Error(tr("Kaloriyani kiriting"));
      const m = { kcal: Math.round(kcal), protein: n(v.protein) || 0, fat: n(v.fat) || 0, carbs: n(v.carbs) || 0 };
      const portion = n(v.portion);
      if (per === "portion" && !Number.isFinite(portion)) throw new Error(tr("1 dona og'irligini kiriting"));
      const food = createCustomFood({ name, ...(per === "100" ? { per100: m } : { perPortion: m }), portionGrams: Number.isFinite(portion) ? portion : undefined });
      onSaved({ ...food, ...(barcode ? { barcode, id: `bc:${barcode}` } : {}), ...(reading ? { source: "label" as const, ref: "Mahsulot yorlig'idan (rasmdan o'qilgan, siz tekshirgan)" } : {}) });
      setName("");
      setV(EMPTY);
      setReading(null);
    } catch (e) {
      setMsg(tr((e as Error).message));
    }
  };

  const field = (label: string, key: keyof Vals, ph = "") => (
    <View style={{ flex: 1, minWidth: 90 }}>
      <Muted style={{ marginBottom: 4 }}>{tr(label)}</Muted>
      <Input value={v[key]} onChangeText={(x) => setV({ ...v, [key]: x })} keyboardType="decimal-pad" placeholder={ph && tr(ph)} />
    </View>
  );

  return (
    <Card style={{ gap: 10 }}>
      {barcode && (
        <Row style={{ gap: 8 }}>
          <Icon name="scan" size={16} color={t.muted} />
          <Muted style={{ fontSize: 13 }}>{tr("Shtrix-kod {c}: keyingi safar skanerlasangiz shu mahsulot darhol chiqadi.", { c: barcode })}</Muted>
        </Row>
      )}
      {ocr && (
        <View style={{ backgroundColor: t.accentSoft, borderRadius: 16, padding: 12, gap: 10 }}>
          <Text style={{ color: t.text, fontWeight: "800" }}>{tr("Yorliqni kamera bilan o'qing")}</Text>
          <Muted style={{ fontSize: 12.5 }}>{tr("Kamerani oziqaviy qiymat jadvaliga tuting: oqsil, yog' va uglevod o'zi o'qiladi, kkal o'zi hisoblanadi. Rasm telefonda o'qiladi va saqlanmaydi.")}</Muted>
          <Row style={{ gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button title={tr("📷 Kamerani ochish")} onPress={() => { setMsg(null); setLive(true); }} disabled={busy} />
            </View>
            <View style={{ flex: 1 }}>
              <Button kind="ghost" title={busy ? tr("O'qilmoqda...") : tr("Galereyadan")} onPress={() => void fromGallery()} disabled={busy} />
            </View>
          </Row>
          <LabelScanner
            visible={live}
            onCancel={() => setLive(false)}
            onDone={(r) => {
              setLive(false);
              apply(r);
            }}
          />
        </View>
      )}
      {reading && (
        <Text style={{ color: reading.guessed ? t.warn : t.ok, fontSize: 13, fontWeight: "600" }}>
          {reading.guessed ? tr("Raqamlar jadvaldagi tartib bo'yicha olindi. Yorliq bilan bir solishtirib, nomini yozing.") : tr("Yorliqdan o'qildi, kkal hisoblandi. Nomini yozing va saqlang.")}
        </Text>
      )}
      {msg && <Text style={{ color: t.warn, fontSize: 13 }}>{msg}</Text>}
      <Input value={name} onChangeText={setName} placeholder={tr("Nomi, masalan: Agusha tvorog")} />
      <Row>
        <Chip label={tr("100 g uchun")} active={per === "100"} onPress={() => setPer("100")} />
        <Chip label={tr("1 dona uchun")} active={per === "portion"} onPress={() => setPer("portion")} />
      </Row>
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        {field("Oqsil, g", "protein")}
        {field("Yog', g", "fat")}
        {field("Uglevod, g", "carbs")}
        {field("Kkal", "kcal", computed !== null ? String(computed) : "")}
      </Row>
      {computed !== null && (
        <Muted style={{ fontSize: 12.5, color: mismatch ? t.warn : t.muted }}>
          {tr("Hisoblangan: 4 × {p} + 9 × {f} + 4 × {c} = {k} kkal", { p: macros.protein, f: macros.fat, c: macros.carbs, k: computed })}
          {mismatch ? ` · ${tr("yorliqdagidan farq qiladi, tekshiring")}` : ""}
        </Muted>
      )}
      {field("1 dona og'irligi, g", "portion", per === "100" ? "ixtiyoriy" : "majburiy")}
      <Button title={kcal !== null && Number.isFinite(kcal) ? `${tr("Saqlash")} · ${Math.round(kcal)} ${tr("kkal")}` : tr("Saqlash")} onPress={save} disabled={!name.trim()} />
    </Card>
  );
}
