import { useMemo, useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import type { Food } from "@ozginbol/core";
import { FOODS, getFood, parseMeal, searchFoods, sumMacros } from "@ozginbol/core";
import { lookupBarcode } from "../barcode";
import QuickAdd from "../components/QuickAdd";
import { Sheet } from "../components/kit";
import { Chip, DashedButton, Gradient, Icon, Input, SectionLabel } from "../components/ui";
import { MEALS, findByBarcode, itemFor, myLibrary, type MealType } from "../diary";
import { canReadLabels } from "../ocr";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";
import DishSheet from "./DishSheet";
import ProductSheet from "./ProductSheet";
import Scanner from "./Scanner";

/**
 * Add food to one meal: search by name (grouped by brand), scan a barcode,
 * type a whole meal in words ("2 ta somsa va choy"), or create a product or
 * a home dish. An empty search shows what this meal usually has.
 */
export default function AddSheet({ day, meal, onClose }: { day: string; meal: MealType | null; onClose: () => void }) {
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr, lang } = useT();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const [product, setProduct] = useState<{ barcode?: string; camera?: boolean } | null>(null);
  const [dish, setDish] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Food | null>(null);
  const label = MEALS.find((m) => m.id === meal)?.label ?? "";

  const library = useMemo(() => myLibrary(state, 40), [state]);
  const lastGrams = (id: string) => library.find((l) => l.food.id === id)?.lastGrams;

  /** Foods this meal usually has, most used first. */
  const usual = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of state.entries) if (e.meal === meal) n.set(e.foodId, (n.get(e.foodId) ?? 0) + 1);
    return [...n]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => state.customFoods.find((f) => f.id === id) ?? getFood(id))
      .filter((f): f is Food => !!f)
      .slice(0, 12);
  }, [state.entries, state.customFoods, meal]);

  const results = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return [];
    const mine = state.customFoods.filter((f) => [f.name.uz, f.brand ?? "", ...f.aliases].some((x) => x.toLowerCase().includes(k)));
    const more = searchFoods(k, 25, state.customFoods).filter((f) => !mine.some((m) => m.id === f.id));
    return [...mine, ...more];
  }, [q, state.customFoods]);

  const groups = useMemo(() => {
    const out = new Map<string, Food[]>();
    for (const f of results) {
      const g = f.brand ?? (f.source === "user" || f.source === "label" ? tr("Mening mahsulotlarim") : tr("Umumiy baza"));
      out.set(g, [...(out.get(g) ?? []), f]);
    }
    return [...out];
  }, [results, tr]);

  /** A whole meal typed in words, when it reads as more than a name. */
  const typed = useMemo(() => {
    if (!/\d|,| va | bilan /.test(q)) return null;
    const r = parseMeal(q, { extraFoods: state.customFoods });
    return r.items.length ? r : null;
  }, [q, state.customFoods]);

  const close = () => {
    setQ("");
    setOpen(null);
    setNote(null);
    setFound(null);
    onClose();
  };
  const add = (food: Food, grams: number) => {
    if (!meal) return;
    dispatch({ type: "addItems", day, meal, items: [itemFor(food, grams)] });
    close();
  };

  const onCode = async (code: string) => {
    setScan(false);
    setNote(null);
    const local = findByBarcode(state, code);
    if (local) {
      setFound(local);
      return setNote({ text: tr("Mahsulotlaringizdan topildi: {name}. Grammini yozing.", { name: local.name[lang] }), ok: true });
    }
    setBusy(true);
    try {
      const food = await lookupBarcode(code);
      if (food) {
        dispatch({ type: "saveFood", food });
        setFound(food);
        setNote({ text: tr("Topildi va mahsulotlaringizga saqlandi: {name}.", { name: food.name[lang] }), ok: true });
      } else {
        setNote({ text: tr("Bu shtrix-kod bazada yo'q. Yorliqni rasmga oling, bir marta saqlasangiz keyingi safar o'zi chiqadi."), ok: false });
        setProduct({ barcode: code, camera: canReadLabels() });
      }
    } catch {
      setNote({ text: tr("Internet bilan bog'lanib bo'lmadi. Yorliqdan qo'shing, shtrix-kod saqlanadi."), ok: false });
      setProduct({ barcode: code });
    } finally {
      setBusy(false);
    }
  };

  const row = (f: Food) => {
    const on = open === f.id;
    return (
      <View key={f.id} style={{ backgroundColor: t.card, borderRadius: 16, padding: 12 }}>
        <Pressable onPress={() => setOpen(on ? null : f.id)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 15.5, fontWeight: "700" }} numberOfLines={2}>
              {f.name[lang]}
            </Text>
            <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 2 }}>
              100 {f.liquid ? "ml" : "g"} · <Text style={{ color: t.text, fontWeight: "700" }}>{f.per100.kcal}</Text> {tr("kkal")} · <Text style={{ color: t.protein }}>{Math.round(f.per100.protein)}</Text> · <Text style={{ color: t.fat }}>{Math.round(f.per100.fat)}</Text> · <Text style={{ color: t.carbs }}>{Math.round(f.per100.carbs)}</Text>
              {lastGrams(f.id) ? ` · ${tr("oxirgi safar {g} g", { g: lastGrams(f.id)! })}` : ""}
            </Text>
          </View>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: on ? t.accent : t.accentSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name={on ? "close" : "plus"} size={18} color={on ? "#fff" : t.accentStrong} />
          </View>
        </Pressable>
        {on && <QuickAdd food={f} grams={lastGrams(f.id)} onAdd={(g) => add(f, g)} />}
      </View>
    );
  };

  const total = typed ? sumMacros(typed.items.map((i) => i.nutrition)) : null;

  return (
    <>
      <Sheet visible={!!meal && !product && !dish} onClose={close} full title={tr("{meal} uchun mahsulot qo'shish", { meal: tr(label) })}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: t.card, borderRadius: 16, paddingLeft: 14, gap: 6 }}>
            <Icon name="search" size={18} color={t.faint} />
            <View style={{ flex: 1 }}>
              <Input value={q} onChangeText={(v) => (setQ(v), setOpen(null))} placeholder={tr("Masalan, tvorog")} autoFocus style={{ backgroundColor: "transparent" }} />
            </View>
          </View>
          {Platform.OS !== "web" && (
            <Pressable onPress={() => setScan(true)} disabled={busy} accessibilityLabel={tr("Shtrix-kod")} style={{ width: 56, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
              <Gradient />
              <Icon name="scan" size={24} color="#fff" />
            </Pressable>
          )}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <DashedButton icon="tag" title={tr("O'z mahsulotim")} color={t.accent2} onPress={() => setProduct({ camera: false })} />
          <DashedButton icon="pot" title={tr("O'z taomim")} color={t.protein} onPress={() => setDish(true)} />
        </View>
        {busy && <Text style={{ color: t.muted }}>{tr("Qidirilmoqda...")}</Text>}
        {note && <Text style={{ color: note.ok ? t.ok : t.warn, fontSize: 13.5, fontWeight: "600" }}>{note.text}</Text>}
        {found && (
          <View style={{ backgroundColor: t.card, borderRadius: 16, padding: 12 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: "800" }}>{found.name[lang]}</Text>
            <QuickAdd food={found} grams={lastGrams(found.id)} onAdd={(g) => add(found, g)} onCancel={() => setFound(null)} />
          </View>
        )}

        {typed && total && (
          <View style={{ backgroundColor: t.accentSoft, borderRadius: 18, padding: 14, gap: 8 }}>
            <SectionLabel color={t.accentStrong}>{tr("Yozganingizdan")}</SectionLabel>
            {typed.items.map((i, n) => (
              <Text key={n} style={{ color: t.text, fontWeight: "600" }}>
                {i.food.name[lang]} · {i.grams} g · {i.nutrition.kcal} {tr("kkal")}
              </Text>
            ))}
            {typed.unknown.length > 0 && <Text style={{ color: t.warn, fontSize: 13 }}>{tr("Topilmadi: {u}", { u: typed.unknown.join(", ") })}</Text>}
            <Pressable
              onPress={() => {
                if (!meal) return;
                dispatch({ type: "addItems", day, meal, items: typed.items });
                close();
              }}
              style={{ height: 50, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center" }}
            >
              <Gradient />
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 15.5 }}>
                {tr("Hammasini qo'shish")} · {total.kcal} {tr("kkal")}
              </Text>
            </Pressable>
          </View>
        )}

        {!q.trim() && (
          <>
            {usual.length > 0 ? (
              <>
                <SectionLabel>{tr("{meal}da ko'p yeyiladi", { meal: tr(label) })}</SectionLabel>
                {usual.map(row)}
              </>
            ) : library.length > 0 ? (
              <>
                <SectionLabel>{tr("Mahsulotlarim")}</SectionLabel>
                {library.slice(0, 12).map((l) => row(l.food))}
              </>
            ) : (
              <View style={{ alignItems: "center", paddingVertical: 36, gap: 10 }}>
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="search" size={28} color={t.faint} />
                </View>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: "700", textAlign: "center" }}>{tr("Mahsulot topish uchun nomini yozing")}</Text>
                <Text style={{ color: t.muted, fontSize: 13.5, textAlign: "center" }}>
                  {tr("Bazada {n} mahsulot", { n: FOODS.length + state.customFoods.length })} · {tr("butun ovqatni ham yozsa bo'ladi: \"2 ta somsa va choy\"")}
                </Text>
              </View>
            )}
            {state.savedMeals.length > 0 && (
              <>
                <SectionLabel style={{ marginTop: 6 }}>{tr("Sevimli ovqatlar")}</SectionLabel>
                <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                  {state.savedMeals.map((m) => (
                    <Chip key={m.id} label={`★ ${m.name}`} onPress={() => setQ(m.text)} />
                  ))}
                </View>
              </>
            )}
          </>
        )}

        {groups.map(([g, list]) => (
          <View key={g} style={{ gap: 8 }}>
            <SectionLabel>{g}</SectionLabel>
            {list.map(row)}
          </View>
        ))}
        {q.trim() && !results.length && !typed && (
          <View style={{ alignItems: "center", paddingVertical: 24, gap: 6 }}>
            <Text style={{ color: t.text, fontWeight: "700" }}>{tr("\"{q}\" topilmadi", { q: q.trim() })}</Text>
            <Text style={{ color: t.muted, textAlign: "center" }}>{tr("O'z mahsulotingizni qo'shing: yorliqdan kamera bilan bir necha soniyada.")}</Text>
          </View>
        )}
      </Sheet>

      <ProductSheet
        visible={!!product}
        barcode={product?.barcode}
        autoCamera={product?.camera}
        onClose={() => setProduct(null)}
        onSaved={(food) => {
          dispatch({ type: "saveFood", food });
          setProduct(null);
          setFound(food);
          setNote({ text: tr("Saqlandi. Endi grammini yozing va qo'shing."), ok: true });
        }}
      />
      <DishSheet
        visible={dish}
        onClose={() => setDish(false)}
        onSaved={(food) => {
          dispatch({ type: "saveFood", food });
          setDish(false);
          setFound(food);
          setNote({ text: tr("Taom saqlandi. Qancha yeganingizni yozing."), ok: true });
        }}
      />
      <Modal visible={scan} animationType="slide" onRequestClose={() => setScan(false)}>
        <Scanner onCode={(c) => void onCode(c)} onCancel={() => setScan(false)} />
      </Modal>
    </>
  );
}
