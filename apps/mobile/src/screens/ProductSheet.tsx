import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Food, FoodCategory, LabelReading } from "@ozginbol/core";
import { createCustomFood } from "@ozginbol/core";
import LabelScanner from "../components/LabelScanner";
import { FooterButtons, Sheet } from "../components/kit";
import { Chip, Gradient, Icon, Input, PillTabs, SectionLabel, UnitInput } from "../components/ui";
import { canReadLabels, readLabelFromGallery } from "../ocr";
import { useT } from "../store";
import { useTheme } from "../theme";

type Unit = "g" | "ml" | "dona" | "porsiya";
const num = (s: string) => (s.trim() === "" ? NaN : parseFloat(s.replace(",", ".")));
const s1 = (x: number | undefined) => (x === undefined ? "" : String(x));
const r1 = (x: number) => Math.round(x * 10) / 10;

const CATEGORIES: { id: FoodCategory; label: string }[] = [
  { id: "sut", label: "Sut mahsuloti" },
  { id: "gosht", label: "Go'sht, baliq, tuxum" },
  { id: "don", label: "Don, makaron" },
  { id: "non", label: "Non" },
  { id: "sabzavot", label: "Sabzavot" },
  { id: "meva", label: "Meva" },
  { id: "yongoq", label: "Yong'oq" },
  { id: "ichimlik", label: "Ichimlik" },
  { id: "shirinlik", label: "Shirinlik" },
  { id: "fastfud", label: "Fastfud" },
  { id: "boshqa", label: "Boshqa" },
];

/**
 * "O'z mahsulotingiz": a product from its label. The camera reads protein,
 * fat and carbs off the nutrition table; calories follow from them unless
 * the label prints its own. Values can be per 100 g / ml or per piece.
 */
export default function ProductSheet({ visible, barcode, autoCamera, onClose, onSaved }: { visible: boolean; barcode?: string; autoCamera?: boolean; onClose: () => void; onSaved: (food: Food) => void }) {
  const t = useTheme();
  const { tr } = useT();
  const ocr = canReadLabels();
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<Unit>("g");
  const [amount, setAmount] = useState("100");
  const [piece, setPiece] = useState("");
  const [p, setP] = useState("");
  const [f, setF] = useState("");
  const [c, setC] = useState("");
  const [kcalOwn, setKcalOwn] = useState("");
  const [more, setMore] = useState(false);
  const [brand, setBrand] = useState("");
  const [code, setCode] = useState(barcode ?? "");
  const [cat, setCat] = useState<FoodCategory>("boshqa");
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [fromLabel, setFromLabel] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setCode(barcode ?? "");
    if (barcode) setMore(true);
    if (autoCamera && ocr) setLive(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const P = num(p), F = num(f), C = num(c);
  const computed = [P, F, C].every(Number.isFinite) ? Math.round(4 * P + 9 * F + 4 * C) : null;
  const kcal = Number.isFinite(num(kcalOwn)) ? num(kcalOwn) : computed;
  const perPiece = unit === "dona" || unit === "porsiya";

  const apply = (x: LabelReading) => {
    setFromLabel(true);
    setUnit(x.per === "portion" ? "porsiya" : "g");
    setAmount(x.per === "portion" ? "1" : "100");
    if (x.portionGrams) setPiece(String(x.portionGrams));
    setP(s1(x.protein));
    setF(s1(x.fat));
    setC(s1(x.carbs));
    setKcalOwn(s1(x.kcal));
    const missing = [x.protein === undefined && tr("oqsil"), x.fat === undefined && tr("yog'"), x.carbs === undefined && tr("uglevod")].filter(Boolean);
    setMsg(missing.length ? { text: tr("O'qilmadi: {m}. Shu raqamni qo'lda yozing.", { m: missing.join(", ") }), ok: false } : { text: tr("Yorliqdan o'qildi, kkal hisoblandi. Nomini yozing va saqlang."), ok: true });
  };

  const gallery = async () => {
    setMsg(null);
    setBusy(true);
    try {
      const r = await readLabelFromGallery();
      if (r === "denied" || r === "cancelled") return;
      if (!r.reading) return setMsg({ text: tr("Yorliqdan qiymatlarni o'qib bo'lmadi. Jadvalni yaqinroqdan, yorug' joyda oling yoki raqamlarni qo'lda yozing."), ok: false });
      apply(r.reading);
    } catch {
      setMsg({ text: tr("Yorliqni o'qib bo'lmadi. Raqamlarni qo'lda yozing."), ok: false });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setName("");
    setP("");
    setF("");
    setC("");
    setKcalOwn("");
    setPiece("");
    setAmount("100");
    setUnit("g");
    setBrand("");
    setMsg(null);
    setFromLabel(false);
  };

  const save = () => {
    try {
      if (kcal === null || !Number.isFinite(kcal)) throw new Error(tr("Kaloriyani kiriting"));
      const a = num(amount);
      const g = num(piece);
      if (!(a > 0)) throw new Error(tr("Yorliqdagi miqdorni kiriting"));
      if (perPiece && !(g > 0)) throw new Error(tr("1 dona og'irligini kiriting"));
      const m = { kcal: kcal / a, protein: (P || 0) / a, fat: (F || 0) / a, carbs: (C || 0) / a };
      const per100 = perPiece
        ? { kcal: Math.round((m.kcal * 100) / g), protein: r1((m.protein * 100) / g), fat: r1((m.fat * 100) / g), carbs: r1((m.carbs * 100) / g) }
        : { kcal: Math.round(m.kcal * 100), protein: r1(m.protein * 100), fat: r1(m.fat * 100), carbs: r1(m.carbs * 100) };
      const food = createCustomFood({ name, per100, portionGrams: g > 0 ? g : undefined, liquid: unit === "ml" });
      const bc = code.trim();
      onSaved({
        ...food,
        category: cat,
        ...(brand.trim() ? { brand: brand.trim() } : {}),
        ...(bc ? { barcode: bc, id: `bc:${bc}` } : {}),
        ...(fromLabel ? { source: "label" as const, ref: "Mahsulot yorlig'idan (rasmdan o'qilgan, siz tekshirgan)" } : {}),
      });
      reset();
    } catch (e) {
      setMsg({ text: tr((e as Error).message), ok: false });
    }
  };

  const macroRow = (label: string, color: string, value: string, set: (v: string) => void) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={{ color: t.text, fontSize: 16, fontWeight: "700", flex: 1 }}>{label}</Text>
      <View style={{ width: 140 }}>
        <UnitInput value={value} onChangeText={set} unit="g" placeholder="0" accessibilityLabel={label} />
      </View>
    </View>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      full
      title={tr("O'z mahsulotingiz")}
      subtitle={tr("Yorliqdagi qiymatlarni kiriting")}
      footer={<FooterButtons cancel={tr("Bekor qilish")} ok={tr("Mahsulot yaratish")} onCancel={onClose} onOk={save} disabled={!name.trim() || kcal === null} />}
    >
      {ocr && (
        <View style={{ gap: 8 }}>
          <Pressable onPress={() => (setMsg(null), setLive(true))} disabled={busy} style={{ height: 60, borderRadius: 18, overflow: "hidden", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <Gradient from={t.carbs} to={t.accent} />
            <Icon name="camera" size={22} color="#fff" />
            <Text style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}>{tr("Yorliqdan kamera bilan to'ldirish")}</Text>
          </Pressable>
          <Pressable onPress={() => void gallery()} disabled={busy} style={{ alignSelf: "center", flexDirection: "row", gap: 6, alignItems: "center", padding: 6 }}>
            <Icon name="image" size={16} color={t.muted} />
            <Text style={{ color: t.muted, fontWeight: "700" }}>{busy ? tr("O'qilmoqda...") : tr("Galereyadagi rasmdan")}</Text>
          </Pressable>
          <LabelScanner visible={live} onCancel={() => setLive(false)} onDone={(r) => (setLive(false), apply(r))} />
        </View>
      )}
      {msg && <Text style={{ color: msg.ok ? t.ok : t.warn, fontSize: 13.5, fontWeight: "600" }}>{msg.text}</Text>}

      <View style={{ gap: 8 }}>
        <SectionLabel>{tr("Nomi")}</SectionLabel>
        <Input value={name} onChangeText={setName} placeholder={tr("Masalan, Agusha tvorog 5%")} />
      </View>

      <SectionLabel style={{ marginTop: 4 }}>{tr("Ozuqaviy qiymatlar")}</SectionLabel>
      <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 14, gap: 12 }}>
        <Text style={{ color: t.muted, fontSize: 13, fontWeight: "700" }}>{tr("Yorliqdagi miqdor")}</Text>
        <UnitInput value={amount} onChangeText={setAmount} unit={unit === "g" || unit === "ml" ? unit : tr(unit)} accessibilityLabel={tr("Yorliqdagi miqdor")} />
        <View style={{ flexDirection: "row" }}>
          <PillTabs
            value={unit}
            onChange={(u) => {
              setUnit(u);
              setAmount(u === "dona" || u === "porsiya" ? "1" : "100");
            }}
            options={[
              { id: "g", label: "g" },
              { id: "ml", label: "ml" },
              { id: "dona", label: tr("dona") },
              { id: "porsiya", label: tr("porsiya") },
            ]}
          />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={{ color: t.muted, fontSize: 13, fontWeight: "700" }}>{perPiece ? tr("1 dona yoki porsiya og'irligi (majburiy)") : tr("1 dona og'irligi (ixtiyoriy)")}</Text>
          <UnitInput value={piece} onChangeText={setPiece} unit={unit === "ml" ? "ml" : "g"} placeholder={perPiece ? "30" : "—"} />
        </View>
      </View>

      <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: t.warnSoft, alignItems: "center", justifyContent: "center" }}>
          <Icon name="flame" size={22} color={t.warn} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.muted, fontSize: 12.5, fontWeight: "700" }}>{tr("Kaloriya")}</Text>
          <Text style={{ color: t.text, fontSize: 26, fontWeight: "800" }}>
            {kcal !== null && Number.isFinite(kcal) ? Math.round(kcal) : "—"}
            <Text style={{ fontSize: 14, color: t.muted }}> {tr("kkal")}</Text>
          </Text>
          <Text style={{ color: t.faint, fontSize: 12 }}>{Number.isFinite(num(kcalOwn)) ? tr("yorliqdagi qiymat") : tr("oqsil, yog' va uglevoddan o'zi hisoblanadi")}</Text>
        </View>
        <View style={{ width: 96 }}>
          <UnitInput value={kcalOwn} onChangeText={setKcalOwn} unit="" placeholder={computed !== null ? String(computed) : tr("kkal")} accessibilityLabel={tr("Yorliqdagi kkal")} />
        </View>
      </View>

      <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 14, gap: 10 }}>
        {macroRow(tr("Oqsil"), t.protein, p, setP)}
        {macroRow(tr("Uglevodlar"), t.carbs, c, setC)}
        {macroRow(tr("Yog'"), t.fat, f, setF)}
      </View>

      <Pressable onPress={() => setMore(!more)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 }}>
        <Icon name={more ? "chevronD" : "chevronR"} size={18} color={t.muted} />
        <Text style={{ color: t.text, fontSize: 16, fontWeight: "700" }}>{tr("Qo'shimcha maydonlar")}</Text>
        <Text style={{ color: t.faint, fontSize: 13 }}>{tr("ixtiyoriy")}</Text>
      </Pressable>
      {more && (
        <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 14, gap: 12 }}>
          <View style={{ gap: 6 }}>
            <Text style={{ color: t.muted, fontSize: 13, fontWeight: "700" }}>{tr("Brend")}</Text>
            <Input value={brand} onChangeText={setBrand} placeholder={tr("Masalan, Nestle")} />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={{ color: t.muted, fontSize: 13, fontWeight: "700" }}>{tr("Shtrix-kod")}</Text>
            <Input value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="4600000000000" />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={{ color: t.muted, fontSize: 13, fontWeight: "700" }}>{tr("Turkum")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {CATEGORIES.map((x) => (
                <Chip key={x.id} label={tr(x.label)} active={cat === x.id} onPress={() => setCat(x.id)} />
              ))}
            </View>
          </View>
        </View>
      )}
    </Sheet>
  );
}
