import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import type { Food } from "@ozginbol/core";
import { createRecipeFood } from "@ozginbol/core";
import { lookupBarcode } from "../barcode";
import { findByBarcode } from "../diary";
import FoodInfo from "../components/FoodInfo";
import ProductForm from "../components/ProductForm";
import { Button, Card, Chip, H1, Input, Muted, Row } from "../components/ui";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";
import Scanner from "./Scanner";

type Mode = "product" | "recipe" | "barcode";

export default function MyFoods({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr, lang } = useT();
  const [mode, setMode] = useState<Mode>("product");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [name, setName] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [yieldG, setYieldG] = useState("");
  const [servings, setServings] = useState("");
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [pendingCode, setPendingCode] = useState<string | undefined>();

  const n = (s: string) => (s.trim() === "" ? NaN : parseFloat(s.replace(",", ".")));
  const save = (food: Food) => {
    dispatch({ type: "saveFood", food });
    setMsg({ text: tr('✅ "{name}" saqlandi: 100 g da {kcal} kkal. Endi uni oddiy yozasiz.', { name: food.name.uz, kcal: food.per100.kcal }), ok: true });
  };

  const recipePreview = (() => {
    if (mode !== "recipe" || !ingredients.trim()) return null;
    try {
      return createRecipeFood({ name: name || tr("Retsept"), ingredients, yieldG: n(yieldG) || undefined, servings: n(servings) || undefined }, state.customFoods);
    } catch {
      return null;
    }
  })();

  const addRecipe = () => {
    if (!recipePreview) return setMsg({ text: tr("Masalliqlarni yozing: 500 g un, 1 kg go'sht..."), ok: false });
    save(createRecipeFood({ name, ingredients, yieldG: n(yieldG) || undefined, servings: n(servings) || undefined }, state.customFoods).food);
    setName("");
    setIngredients("");
    setYieldG("");
    setServings("");
  };

  const findCode = async (c: string) => {
    setScanning(false);
    setCode(c);
    setBusy(true);
    setMsg(null);
    try {
      const local = findByBarcode(state, c);
      if (local) return setMsg({ text: tr("Bu mahsulot allaqachon saqlangan: {name}.", { name: local.name.uz }), ok: true });
      const food = await lookupBarcode(c);
      if (food) save(food);
      else {
        setPendingCode(c);
        setMode("product");
        setMsg({ text: tr("Bu shtrix-kod bazada yo'q. Yorliqni rasmga oling, bir marta saqlasangiz keyingi safar o'zi chiqadi."), ok: false });
      }
    } catch {
      setMsg({ text: tr("Internet bilan bog'lanib bo'lmadi."), ok: false });
    } finally {
      setBusy(false);
    }
  };

  if (scanning) return <Scanner onCode={findCode} onCancel={() => setScanning(false)} />;


  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }} keyboardShouldPersistTaps="handled">
      <Row style={{ justifyContent: "space-between" }}>
        <H1>{tr("Mahsulotlarim")}</H1>
        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={tr("Yopish")}>
          <Text style={{ color: t.muted, fontSize: 28 }}>×</Text>
        </Pressable>
      </Row>

      <Row style={{ flexWrap: "wrap" }}>
        <Chip label={tr("🏷 Mahsulot")} active={mode === "product"} onPress={() => setMode("product")} />
        <Chip label={tr("🍲 Retsept")} active={mode === "recipe"} onPress={() => setMode("recipe")} />
        <Chip label={tr("📷 Shtrix-kod")} active={mode === "barcode"} onPress={() => setMode("barcode")} />
      </Row>

      {msg && (
        <Card style={{ backgroundColor: msg.ok ? t.accentSoft : t.card2, borderColor: "transparent", paddingVertical: 12 }}>
          <Text style={{ color: msg.ok ? t.text : t.warn }}>{msg.text}</Text>
        </Card>
      )}

      {mode === "product" && <ProductForm key={pendingCode ?? "none"} barcode={pendingCode} onSaved={(food) => { save(food); setPendingCode(undefined); }} />}

      {mode === "recipe" && (
        <Card style={{ gap: 10 }}>
          <Input value={name} onChangeText={setName} placeholder={tr("Nomi, masalan: Onamning oshi")} />
          <Input
            value={ingredients}
            onChangeText={setIngredients}
            multiline
            placeholder={tr("1 kg guruch, 1 kg mol go'shti, 250 g yog', 1 kg sabzi, 300 g piyoz")}
            style={{ minHeight: 80, textAlignVertical: "top" }}
          />
          <Row style={{ gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Muted style={{ marginBottom: 4 }}>{tr("Tayyor og'irligi, g")}</Muted>
              <Input value={yieldG} onChangeText={setYieldG} keyboardType="number-pad" placeholder={tr("tortib ko'ring")} />
            </View>
            <View style={{ flex: 1 }}>
              <Muted style={{ marginBottom: 4 }}>{tr("Necha porsiya")}</Muted>
              <Input value={servings} onChangeText={setServings} keyboardType="number-pad" placeholder={tr("ixtiyoriy")} />
            </View>
          </Row>
          {recipePreview && (
            <View style={{ backgroundColor: t.card2, borderRadius: 12, padding: 12 }}>
              {recipePreview.parsed.items.map((i) => (
                <Muted key={i.input}>
                  {i.grams} g {i.food.name[lang]}: {i.nutrition.kcal} {tr("kkal")}
                </Muted>
              ))}
              {recipePreview.parsed.unknown.length > 0 && <Text style={{ color: t.warn }}>{tr("Topilmadi")}: {recipePreview.parsed.unknown.join(", ")}</Text>}
              <Text style={{ color: t.text, fontWeight: "700", marginTop: 6 }}>
                {tr("100 g da {kcal} kkal", { kcal: recipePreview.food.per100.kcal })}
                {recipePreview.food.portions.porsiya
                  ? ` · ${tr("1 porsiya {g} g = {kcal} kkal", { g: recipePreview.food.portions.porsiya, kcal: Math.round((recipePreview.food.per100.kcal * recipePreview.food.portions.porsiya) / 100) })}`
                  : ""}
              </Text>
            </View>
          )}
          <Button title={tr("Saqlash")} onPress={addRecipe} disabled={!name.trim()} />
        </Card>
      )}

      {mode === "barcode" && (
        <Card style={{ gap: 10 }}>
          <Muted>{tr("Do'kon mahsulotining shtrix-kodini skanerlang: qiymatlar Open Food Facts ochiq bazasidan olinadi.")}</Muted>
          {Platform.OS !== "web" && <Button title={busy ? tr("Qidirilmoqda...") : tr("📷 Kamerani ochish")} onPress={() => setScanning(true)} disabled={busy} />}
          <Row style={{ gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input value={code} onChangeText={setCode} keyboardType="number-pad" placeholder={tr("yoki raqamini yozing")} />
            </View>
            <Button kind="ghost" title={tr("Topish")} onPress={() => code.trim() && findCode(code.trim())} disabled={busy} />
          </Row>
        </Card>
      )}

      {state.customFoods.length > 0 && (
        <Card>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: "700", marginBottom: 4 }}>{tr("Saqlanganlar")}</Text>
          {state.customFoods.map((f) => (
            <View key={f.id} style={{ borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 10 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <Pressable style={{ flex: 1 }} onPress={() => setOpen(open === f.id ? null : f.id)}>
                  <Text style={{ color: t.text, fontWeight: "600" }}>{f.name.uz}</Text>
                  <Muted>
                    100 g: {f.per100.kcal} {tr("kkal")}
                    {f.portions.dona ? ` · ${tr("1 dona {g} g", { g: f.portions.dona })}` : ""}
                    {f.recipe ? ` · ${tr("retsept")}` : f.id.startsWith("off:") ? ` · ${tr("shtrix-kod")}` : ""}
                  </Muted>
                </Pressable>
                <Pressable onPress={() => dispatch({ type: "removeFood", id: f.id })} hitSlop={10} accessibilityLabel={tr("{name}ni o'chirish", { name: f.name.uz })}>
                  <Text style={{ color: t.muted, fontSize: 20 }}>🗑</Text>
                </Pressable>
              </Row>
              {open === f.id && <FoodInfo food={f} />}
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}
