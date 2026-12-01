import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Food } from "@ozginbol/core";
import { scaleMacros } from "@ozginbol/core";
import { useT } from "../store";
import { useTheme } from "../theme";
import { Button, Chip, Input, Muted, Row } from "./ui";

/**
 * Weigh-and-add: type the grams, calories and macros follow at once.
 * Starts from the amount the user logged last time.
 */
export default function QuickAdd({ food, grams: start, onAdd, onCancel }: { food: Food; grams?: number; onAdd: (grams: number) => void; onCancel?: () => void }) {
  const t = useTheme();
  const { tr, lang } = useT();
  const piece = food.portions.dona;
  const [g, setG] = useState(String(Math.round(start ?? piece ?? 100)));
  const grams = parseFloat(g.replace(",", "."));
  const valid = Number.isFinite(grams) && grams > 0 && grams <= 5000;
  const m = scaleMacros(food.per100, valid ? grams : 0);
  const unit = food.liquid ? "ml" : "g";
  const bump = (d: number) => setG(String(Math.max(1, Math.round((valid ? grams : 0) + d))));

  return (
    <View style={{ backgroundColor: t.card2, borderRadius: 18, padding: 14, gap: 10, marginTop: 8 }}>
      <Row style={{ gap: 10 }}>
        <View style={{ width: 110 }}>
          <Input value={g} onChangeText={setG} keyboardType="decimal-pad" selectTextOnFocus style={{ fontSize: 22, fontWeight: "800", textAlign: "center" }} accessibilityLabel={tr("Gramm")} />
        </View>
        <Text style={{ color: t.muted, fontSize: 16, fontWeight: "700" }}>{unit}</Text>
        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <Text style={{ color: t.text, fontSize: 26, fontWeight: "800", letterSpacing: -0.6 }}>
            {valid ? m.kcal : "—"}
            <Text style={{ fontSize: 13, color: t.muted }}> {tr("kkal")}</Text>
          </Text>
          <Muted style={{ fontSize: 12 }}>
            {tr("O")} {m.protein} · {tr("Y")} {m.fat} · {tr("U")} {m.carbs}
          </Muted>
        </View>
      </Row>
      <Row style={{ flexWrap: "wrap" }}>
        <Chip label="−50" onPress={() => bump(-50)} />
        <Chip label="−10" onPress={() => bump(-10)} />
        <Chip label="+10" onPress={() => bump(10)} />
        <Chip label="+50" onPress={() => bump(50)} />
        <Chip label={`100 ${unit}`} active={grams === 100} onPress={() => setG("100")} />
        {piece ? <Chip label={`${tr("1 dona")} · ${piece} g`} active={grams === piece} onPress={() => setG(String(piece))} /> : null}
      </Row>
      <Muted style={{ fontSize: 12 }}>
        {food.name[lang]} · 100 {unit}: {food.per100.kcal} {tr("kkal")}
      </Muted>
      <Button title={valid ? `${tr("Qo'shish")} · ${m.kcal} ${tr("kkal")}` : tr("Qo'shish")} onPress={() => valid && onAdd(grams)} disabled={!valid} />
      {onCancel && (
        <Pressable onPress={onCancel} hitSlop={8} style={{ alignSelf: "center", padding: 4 }}>
          <Text style={{ color: t.muted, fontWeight: "700" }}>{tr("Bekor qilish")}</Text>
        </Pressable>
      )}
    </View>
  );
}
