import { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import type { Food, ParsedItem, SizeKey } from "@ozginbol/core";
import {
  SIZE_LABELS,
  formatUnit,
  parseMeal,
  scaleMacros,
  searchFoods,
  sumMacros,
} from "@ozginbol/core";
import { lookupBarcode } from "../barcode";
import FoodInfo from "../components/FoodInfo";
import ProductForm from "../components/ProductForm";
import QuickAdd from "../components/QuickAdd";
import {
  Button,
  Card,
  Chip,
  H1,
  H2,
  Icon,
  Input,
  Muted,
  Row,
  type IconName,
} from "../components/ui";
import {
  MEALS,
  findByBarcode,
  frequentInputs,
  itemFor,
  myLibrary,
  type MealType,
} from "../diary";
import { canReadLabels } from "../ocr";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";
import Scanner from "./Scanner";

const POPULAR = [
  "1 porsiya osh",
  "1 ta somsa",
  "1 kosa lag'mon",
  "5 ta manti",
  "1 bo'lak non",
  "1 piyola choy",
  "2 ta tuxum",
  "1 stakan qatiq",
];

export default function AddFood({
  day,
  meal: initialMeal,
  onClose,
  onMyFoods,
}: {
  day: string;
  meal: MealType;
  onClose: () => void;
  onMyFoods: () => void;
}) {
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr, lang } = useT();
  const [meal, setMeal] = useState<MealType>(initialMeal);
  const [text, setText] = useState("");
  const [edits, setEdits] = useState<
    Record<number, { g: number; size?: SizeKey }>
  >({});
  const [open, setOpen] = useState<number | null>(null);
  const [scan, setScan] = useState(false);
  const [newProduct, setNewProduct] = useState<{
    barcode?: string;
    photo?: boolean;
  } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [fromScan, setFromScan] = useState(false);
  const [q, setQ] = useState("");
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const library = useMemo(() => myLibrary(state), [state]);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return library;
    const hits = library.filter((l) =>
      [l.food.name.uz, l.food.name[lang], ...l.food.aliases].some((x) =>
        x.toLowerCase().includes(k),
      ),
    );
    const more = searchFoods(k, 6, state.customFoods)
      .filter((f) => !hits.some((h) => h.food.id === f.id))
      .map((food) => ({
        food,
        mine: false,
        lastGrams: undefined,
        lastAt: undefined,
      }));
    return [...hits, ...more];
  }, [library, q, lang, state.customFoods]);
  const parsed = useMemo(
    () => parseMeal(text, { extraFoods: state.customFoods }),
    [text, state.customFoods],
  );
  const quick = useMemo(() => {
    const mine = frequentInputs(state, 8);
    return [...mine, ...POPULAR.filter((p) => !mine.includes(p))].slice(0, 10);
  }, [state]);

  const items: ParsedItem[] = parsed.items.map((it, i) => {
    const e = edits[i];
    if (!e) return it;
    const unitG =
      e.size && it.food.sizes?.[e.size]
        ? it.food.sizes[e.size]!
        : it.grams / it.quantity;
    return {
      ...it,
      grams: e.g,
      quantity: Math.round((e.g / unitG) * 10) / 10,
      size: e.size ?? it.size,
      nutrition: scaleMacros(it.food.per100, e.g),
    };
  });
  const total = sumMacros(items.map((i) => i.nutrition));
  const setG = (i: number, g: number, size?: SizeKey) =>
    setEdits((o) => ({
      ...o,
      [i]: { g: Math.max(1, Math.round(g)), size: size ?? o[i]?.size },
    }));

  const append = (s: string) => {
    setEdits({});
    setText((cur) => (cur.trim() ? `${cur.trim()}, ${s}` : s));
  };
  const save = () => {
    if (!items.length) return;
    dispatch({ type: "addItems", day, meal, items });
    onClose();
  };
  const addFood = (food: Food, grams: number) => {
    dispatch({ type: "addItems", day, meal, items: [itemFor(food, grams)] });
    onClose();
  };
  const pick = (food: Food, text: string) => {
    setPicked(food.id);
    setFromScan(true);
    setQ("");
    setNote({ text, ok: true });
  };
  const onCode = async (code: string) => {
    setScan(false);
    setNote(null);
    const local = findByBarcode(state, code);
    if (local)
      return pick(
        local,
        tr("Mahsulotlaringizdan topildi: {name}. Grammini yozing.", {
          name: local.name[lang],
        }),
      );
    setBusy(true);
    try {
      const food = await lookupBarcode(code);
      if (food) {
        dispatch({ type: "saveFood", food });
        pick(
          food,
          tr("Topildi va mahsulotlaringizga saqlandi: {name}.", {
            name: food.name[lang],
          }),
        );
      } else {
        setNewProduct({ barcode: code, photo: canReadLabels() });
        setNote({
          text: tr(
            "Bu shtrix-kod bazada yo'q. Yorliqni rasmga oling, bir marta saqlasangiz keyingi safar o'zi chiqadi.",
          ),
          ok: false,
        });
      }
    } catch {
      setNewProduct({ barcode: code });
      setNote({
        text: tr(
          "Internet bilan bog'lanib bo'lmadi. Yorliqdan qo'shing, shtrix-kod saqlanadi.",
        ),
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  if (scan)
    return (
      <Scanner onCode={(c) => void onCode(c)} onCancel={() => setScan(false)} />
    );

  const pickedFood = picked
    ? (library.find((l) => l.food.id === picked)?.food ??
      state.customFoods.find((f) => f.id === picked))
    : undefined;
  const action = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={{
        flex: 1,
        backgroundColor: t.card,
        borderRadius: 18,
        paddingVertical: 14,
        alignItems: "center",
        gap: 6,
        borderWidth: 1,
        borderColor: t.border,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 13,
          backgroundColor: t.accentSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size={20} color={t.accent} />
      </View>
      <Text
        style={{
          color: t.text,
          fontWeight: "700",
          fontSize: 12.5,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      <Row style={{ justifyContent: "space-between" }}>
        <H1>{tr("Nima yedingiz?")}</H1>
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityLabel={tr("Yopish")}
        >
          <Text style={{ color: t.muted, fontSize: 28 }}>×</Text>
        </Pressable>
      </Row>

      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {MEALS.map((m) => (
          <Chip
            key={m.id}
            label={`${m.icon} ${tr(m.label)}`}
            active={meal === m.id}
            onPress={() => setMeal(m.id)}
          />
        ))}
      </View>

      <Row style={{ gap: 10 }}>
        {Platform.OS !== "web" &&
          action("scan", busy ? tr("Qidirilmoqda...") : tr("Shtrix-kod"), () =>
            setScan(true),
          )}
        {action(
          "tag",
          canReadLabels() ? tr("Yorliq rasmi") : tr("Yangi mahsulot"),
          () => {
            setNote(null);
            setNewProduct({ photo: canReadLabels() });
          },
        )}
        {action("star", tr("Mahsulotlarim"), onMyFoods)}
      </Row>

      {note && (
        <Text
          style={{
            color: note.ok ? t.ok : t.warn,
            fontSize: 13.5,
            fontWeight: "600",
          }}
        >
          {note.text}
        </Text>
      )}

      {newProduct && (
        <ProductForm
          barcode={newProduct.barcode}
          autoPhoto={newProduct.photo}
          onSaved={(food) => {
            dispatch({ type: "saveFood", food });
            setNewProduct(null);
            pick(food, tr("Saqlandi. Endi grammini yozing va qo'shing."));
          }}
        />
      )}

      {pickedFood && fromScan && !newProduct && (
        <Card>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: "800" }}>
            {pickedFood.name[lang]}
          </Text>
          <QuickAdd
            food={pickedFood}
            grams={library.find((l) => l.food.id === pickedFood.id)?.lastGrams}
            onAdd={(g) => addFood(pickedFood, g)}
            onCancel={() => setPicked(null)}
          />
        </Card>
      )}

      <Input
        value={text}
        onChangeText={(v) => {
          setText(v);
          setEdits({});
        }}
        placeholder={tr("Masalan: 2 ta katta somsa va 1 piyola choy")}
        multiline
        autoFocus
        style={{ minHeight: 90, fontSize: 18, textAlignVertical: "top" }}
      />

      {items.length > 0 && (
        <Card>
          {items.map((it, i) => {
            const unitG = it.grams / it.quantity;
            const count = Math.max(1, Math.round(it.quantity));
            const sizes =
              it.food.sizes && it.unit === it.food.defaultUnit
                ? it.food.sizes
                : null;
            return (
              <View
                key={i}
                style={{
                  paddingVertical: 8,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: t.border,
                }}
              >
                <Pressable onPress={() => setOpen(open === i ? null : i)}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text
                        style={{
                          color: t.text,
                          fontWeight: "600",
                          fontSize: 15,
                        }}
                      >
                        {it.food.name[lang]}
                      </Text>
                      <Muted>
                        {it.unit === "g" || it.unit === "ml"
                          ? ""
                          : `${formatUnit(it.unit, it.quantity, lang)}${it.size ? ` (${tr(SIZE_LABELS[it.size])})` : ""} · `}
                        {it.grams} {it.food.liquid ? "ml" : "g"}
                        {it.confidence < 0.9
                          ? ` · ${tr('"{input}" deb tushundik', { input: it.input })}`
                          : ""}
                      </Muted>
                    </View>
                    <Text
                      style={{ color: t.text, fontWeight: "800", fontSize: 16 }}
                    >
                      {it.nutrition.kcal}
                    </Text>
                  </Row>
                </Pressable>
                {open === i && (
                  <View style={{ marginTop: 8 }}>
                    <Row style={{ flexWrap: "wrap" }}>
                      <Chip
                        label="−"
                        onPress={() =>
                          setG(
                            i,
                            it.grams -
                              (it.unit === "g" || it.unit === "ml"
                                ? 50
                                : unitG * 0.5),
                          )
                        }
                      />
                      <Chip
                        label="+"
                        onPress={() =>
                          setG(
                            i,
                            it.grams +
                              (it.unit === "g" || it.unit === "ml"
                                ? 50
                                : unitG * 0.5),
                          )
                        }
                      />
                      {sizes &&
                        (Object.keys(sizes) as SizeKey[]).map((s) => (
                          <Chip
                            key={s}
                            label={`${tr(SIZE_LABELS[s])} ${sizes[s]} g`}
                            active={it.grams === sizes[s]! * count}
                            onPress={() => setG(i, sizes[s]! * count, s)}
                          />
                        ))}
                    </Row>
                    <FoodInfo food={it.food} />
                  </View>
                )}
              </View>
            );
          })}
          <Row
            style={{
              justifyContent: "space-between",
              marginTop: 8,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: t.border,
            }}
          >
            <Muted>
              {tr("O")} {Math.round(total.protein)} g · {tr("Y")}{" "}
              {Math.round(total.fat)} g · {tr("U")} {Math.round(total.carbs)} g
            </Muted>
            <Text style={{ color: t.accent, fontWeight: "800", fontSize: 20 }}>
              {total.kcal} {tr("kkal")}
            </Text>
          </Row>
          <Muted style={{ fontSize: 12, marginTop: 4 }}>
            {tr("Taomni bosing: hajmi, grammi va kaloriya manbasi.")}
          </Muted>
        </Card>
      )}

      {parsed.unknown.map((u) => {
        const sugg = searchFoods(u, 3, state.customFoods);
        return (
          <Card key={u} style={{ backgroundColor: t.card2 }}>
            <Text style={{ color: t.text }}>
              {tr('"{u}" bazada topilmadi.', { u })}
            </Text>
            <View
              style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 8 }}
            >
              {sugg.map((s) => (
                <Chip
                  key={s.id}
                  label={s.name[lang]}
                  onPress={() =>
                    setText((cur) => cur.replace(u, s.aliases[0] ?? s.name.uz))
                  }
                />
              ))}
              <Chip label={tr("➕ O'zim qo'shaman")} onPress={onMyFoods} />
            </View>
          </Card>
        );
      })}

      <Button
        title={
          items.length
            ? `${tr("Qo'shish")} · ${total.kcal} ${tr("kkal")}`
            : tr("Qo'shish")
        }
        onPress={save}
        disabled={!items.length}
      />

      <Card style={{ gap: 4 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <H2 style={{ marginBottom: 0 }}>{tr("Mahsulotlarim")}</H2>
          <Muted style={{ fontSize: 12 }}>
            {tr("gramm yozing, kaloriya o'zi hisoblanadi")}
          </Muted>
        </Row>
        <Row style={{ gap: 8, marginVertical: 6 }}>
          <Icon name="search" size={18} color={t.faint} />
          <View style={{ flex: 1 }}>
            <Input
              value={q}
              onChangeText={setQ}
              placeholder={tr("Qidirish: somsa, manti, un, olma...")}
            />
          </View>
        </Row>
        {shown.length === 0 && (
          <Muted style={{ fontSize: 13 }}>
            {tr(
              "Hali mahsulot yo'q. Shtrix-kodni skanerlang, yorliqni rasmga oling yoki yuqoriga yozing: yeganlaringiz shu yerda saqlanib boradi.",
            )}
          </Muted>
        )}
        {shown.slice(0, 30).map((l) => {
          const on = picked === l.food.id && !fromScan;
          const pinned =
            state.pinned.includes(l.food.id) ||
            state.customFoods.some((f) => f.id === l.food.id);
          return (
            <View
              key={l.food.id}
              style={{
                borderTopWidth: 1,
                borderTopColor: t.border,
                paddingVertical: 10,
              }}
            >
              <Row style={{ gap: 10 }}>
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => {
                    setFromScan(false);
                    setPicked(on ? null : l.food.id);
                  }}
                >
                  <Text
                    style={{ color: t.text, fontWeight: "700", fontSize: 15 }}
                  >
                    {l.food.name[lang]}
                  </Text>
                  <Muted style={{ fontSize: 12.5 }}>
                    100 {l.food.liquid ? "ml" : "g"}: {l.food.per100.kcal}{" "}
                    {tr("kkal")}
                    {l.lastGrams
                      ? ` · ${tr("oxirgi safar {g} g", { g: l.lastGrams })}`
                      : ""}
                    {l.food.barcode ? ` · ${tr("shtrix-kod")}` : ""}
                  </Muted>
                </Pressable>
                {!state.customFoods.some((f) => f.id === l.food.id) && (
                  <Pressable
                    onPress={() =>
                      dispatch({ type: "pin", id: l.food.id, on: !pinned })
                    }
                    hitSlop={8}
                    accessibilityLabel={tr("Mahsulotlarimga qo'shish")}
                  >
                    <Text
                      style={{ fontSize: 20, color: pinned ? t.fat : t.faint }}
                    >
                      {pinned ? "★" : "☆"}
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => {
                    setFromScan(false);
                    setPicked(on ? null : l.food.id);
                  }}
                  hitSlop={8}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: on ? t.accent : t.accentSoft,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon
                    name={on ? "close" : "plus"}
                    size={18}
                    color={on ? t.accentInk : t.accent}
                  />
                </Pressable>
              </Row>
              {on && (
                <QuickAdd
                  food={l.food}
                  grams={l.lastGrams}
                  onAdd={(g) => addFood(l.food, g)}
                />
              )}
            </View>
          );
        })}
      </Card>

      <View>
        <Text style={{ color: t.muted, marginBottom: 8 }}>
          {tr("Tez qo'shish")}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {state.savedMeals.map((m) => (
            <Chip
              key={m.id}
              label={`★ ${m.name}`}
              onPress={() => append(m.text)}
            />
          ))}
          {quick.map((q) => (
            <Chip key={q} label={q} onPress={() => append(q)} />
          ))}
        </View>
      </View>
      <Button
        kind="ghost"
        title={tr("➕ O'z mahsulotim · retsept · shtrix-kod")}
        onPress={onMyFoods}
      />
    </ScrollView>
  );
}
