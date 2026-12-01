import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Food } from "@ozginbol/core";
import { createCustomFood, scaleMacros, searchFoods, sumMacros } from "@ozginbol/core";
import { FooterButtons, Sheet } from "../components/kit";
import { Icon, Input, SectionLabel, UnitInput } from "../components/ui";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";

const num = (s: string) => parseFloat(s.replace(",", "."));
const r1 = (x: number) => Math.round(x * 10) / 10;

/**
 * "O'z taomingiz": a home dish from its ingredients. Pick products, write
 * the grams, and the dish's calories per 100 g are worked out. The cooked
 * weight is optional: water boils off, so a pot often weighs less than its
 * ingredients.
 */
export default function DishSheet({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved: (food: Food) => void }) {
  const t = useTheme();
  const { state } = useDiary();
  const { tr, lang } = useT();
  const [name, setName] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<{ food: Food; g: string }[]>([]);
  const [cooked, setCooked] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const hits = useMemo(() => (q.trim() ? searchFoods(q, 8, state.customFoods) : []), [q, state.customFoods]);

  const rows = items.map((i) => ({ ...i, grams: Math.max(0, num(i.g) || 0) }));
  const raw = rows.reduce((a, i) => a + i.grams, 0);
  const total = sumMacros(rows.map((i) => scaleMacros(i.food.per100, i.grams)));
  const weight = num(cooked) > 0 ? num(cooked) : raw;

  const save = () => {
    try {
      if (!name.trim()) throw new Error(tr("Nomi kerak"));
      if (!rows.length || raw <= 0) throw new Error(tr("Kamida bitta mahsulot qo'shing"));
      const k = 100 / weight;
      const food = createCustomFood({ name, per100: { kcal: Math.round(total.kcal * k), protein: r1(total.protein * k), fat: r1(total.fat * k), carbs: r1(total.carbs * k) }, portionGrams: undefined });
      onSaved({ ...food, ref: rows.map((i) => `${i.food.name.uz} ${i.grams} g`).join(", ") + (num(cooked) > 0 ? ` · tayyor ${weight} g` : "") });
      setName("");
      setItems([]);
      setCooked("");
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      full
      title={tr("O'z taomingiz")}
      subtitle={tr("Tarkibidan kaloriya o'zi hisoblanadi")}
      footer={<FooterButtons cancel={tr("Bekor qilish")} ok={tr("Taomni qo'shish")} onCancel={onClose} onOk={save} disabled={!name.trim() || !items.length} />}
    >
      <View style={{ gap: 8 }}>
        <SectionLabel>{tr("Nomi")}</SectionLabel>
        <Input value={name} onChangeText={setName} placeholder={tr("Masalan, uy oshi")} />
      </View>

      <SectionLabel style={{ marginTop: 4 }}>{tr("Tarkibi")}</SectionLabel>
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: t.card, borderRadius: 16, paddingHorizontal: 14, gap: 8 }}>
        <Icon name="search" size={18} color={t.faint} />
        <View style={{ flex: 1 }}>
          <Input value={q} onChangeText={setQ} placeholder={tr("Mahsulot qidiring: guruch, go'sht...")} style={{ backgroundColor: "transparent", paddingHorizontal: 0 }} />
        </View>
      </View>
      {hits.map((f) => (
        <Pressable
          key={f.id}
          onPress={() => {
            setItems([...items.filter((i) => i.food.id !== f.id), { food: f, g: String(f.portions.dona ?? 100) }]);
            setQ("");
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: t.card, borderRadius: 14, padding: 12 }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: "700" }}>{f.name[lang]}</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>100 g · {f.per100.kcal} {tr("kkal")}</Text>
          </View>
          <Icon name="plus" size={20} color={t.accentStrong} />
        </Pressable>
      ))}

      {items.length > 0 && (
        <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 12, gap: 8 }}>
          {rows.map((i, n) => (
            <View key={i.food.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: "700" }} numberOfLines={1}>
                  {i.food.name[lang]}
                </Text>
                <Text style={{ color: t.muted, fontSize: 12.5 }}>
                  {Math.round((i.food.per100.kcal * i.grams) / 100)} {tr("kkal")}
                </Text>
              </View>
              <View style={{ width: 110 }}>
                <UnitInput value={i.g} onChangeText={(v) => setItems(items.map((x, k) => (k === n ? { ...x, g: v } : x)))} unit="g" accessibilityLabel={i.food.name[lang]} />
              </View>
              <Pressable onPress={() => setItems(items.filter((_, k) => k !== n))} hitSlop={8} accessibilityLabel={tr("O'chirish")}>
                <Icon name="close" size={18} color={t.faint} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <View style={{ gap: 6 }}>
        <Text style={{ color: t.muted, fontSize: 13, fontWeight: "700" }}>{tr("Tayyor taom og'irligi (ixtiyoriy)")}</Text>
        <UnitInput value={cooked} onChangeText={setCooked} unit="g" placeholder={raw ? String(Math.round(raw)) : "—"} />
      </View>

      <View style={{ backgroundColor: t.accentSoft, borderRadius: 20, padding: 16, gap: 6 }}>
        <Text style={{ color: t.accentStrong, fontSize: 12, fontWeight: "800", letterSpacing: 1 }}>{tr("TAOMDA JAMI")}</Text>
        <Text style={{ color: t.text, fontSize: 24, fontWeight: "800" }}>
          {Math.round(total.kcal)} <Text style={{ fontSize: 14, color: t.muted }}>{tr("kkal")} · {Math.round(weight)} g</Text>
        </Text>
        <Text style={{ color: t.muted, fontWeight: "600" }}>
          <Text style={{ color: t.protein }}>{tr("O")} {Math.round(total.protein)}</Text> · <Text style={{ color: t.fat }}>{tr("Y")} {Math.round(total.fat)}</Text> · <Text style={{ color: t.carbs }}>{tr("U")} {Math.round(total.carbs)}</Text>
          {weight > 0 ? ` · 100 g: ${Math.round((total.kcal * 100) / weight)} ${tr("kkal")}` : ""}
        </Text>
      </View>
      {err && <Text style={{ color: t.warn, fontWeight: "600" }}>{tr(err)}</Text>}
    </Sheet>
  );
}
