import { useMemo, useState } from "react";
import { Pressable, ScrollView, Share, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { formatUnit, getFood, monthDay, sumMicros, type Lang, type Tr } from "@ozginbol/core";
import { Card, Icon, IconButton, Row, type IconName } from "../components/ui";
import { Badge, MonthCalendar, Sheet } from "../components/kit";
import { FastingCard, MenuCta, MicrosCard, ScoreCard, StepsCard } from "../components/TodayExtras";
import { MEALS, MEAL_SHARE, dayKey, shiftDay, streak, summarize, targetsFor, tips, targetsOf, type MealType } from "../diary";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";

export function dayTitle(day: string, tr: Tr, lang: Lang): string {
  const today = dayKey();
  const [, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = monthDay(d, m, lang);
  if (day === today) return `${tr("Bugun")} · ${date}`;
  if (day === shiftDay(today, -1)) return `${tr("Kecha")} · ${date}`;
  return date;
}

export const MEAL_ICON: Record<MealType, IconName> = { breakfast: "sun", lunch: "bowl", dinner: "moon", snack: "apple" };
const MEAL_TIP: Record<MealType, string> = {
  breakfast: "Nonushtaga oqsil qo'shing: tuxum, tvorog yoki qatiq uzoq to'q tutadi.",
  lunch: "Likopchaning yarmi sabzavot, choragi go'sht, choragi guruch yoki non.",
  dinner: "Kechki ovqatni uxlashdan 2-3 soat oldin yeng, yengilroq bo'lsin.",
  snack: "Tamaddi uchun meva, bir hovuch yong'oq yoki qatiq.",
};
const SODIUM_MAX = 2300;

/** Two rings: calories outside, water inside. */
function DoubleRing({ kcal, budget, water, waterGoal, showWater, children }: { kcal: number; budget: number; water: number; waterGoal: number; showWater: boolean; children: React.ReactNode }) {
  const t = useTheme();
  const size = 232;
  const ring = (r: number, w: number, ratio: number, stroke: string, track: string) => {
    const c = 2 * Math.PI * r;
    return (
      <>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={w} fill="none" />
        {ratio > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={stroke}
            strokeWidth={w}
            fill="none"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - Math.min(1, ratio))}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </>
    );
  };
  const over = kcal > budget;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="kc" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={t.accent2} />
            <Stop offset="1" stopColor={t.accent} />
          </LinearGradient>
        </Defs>
        {ring(size / 2 - 12, 18, budget > 0 ? kcal / budget : 0, over ? t.warn : "url(#kc)", t.card2)}
        {showWater && ring(size / 2 - 36, 10, waterGoal > 0 ? water / waterGoal : 0, t.water, t.card2)}
      </Svg>
      {children}
    </View>
  );
}

export default function Diary({ day, setDay, onAdd, onMenu }: { day: string; setDay: (d: string) => void; onAdd: (meal: MealType) => void; onMenu: () => void }) {
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr, lang } = useT();
  const s = state.settings;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [calendar, setCalendar] = useState(false);
  const sum = summarize(state, day);
  const tg = targetsFor(state, day);
  const budget = (tg?.calories ?? 2000) + Math.round(sum.burned);
  const left = budget - sum.food.kcal;
  const waterGoal = tg?.waterMl ?? 2000;
  const waterPct = Math.round((sum.waterMl / waterGoal) * 100);
  const isToday = day === dayKey();
  const st = streak(state);
  const advice = tips(sum, targetsOf(state), undefined, tr);
  const yesterday = summarize(state, shiftDay(day, -1));
  const sodium = useMemo(() => (s.showSodium ? Math.round(sumMicros(sum.entries, state.customFoods).micros.sodium) : 0), [s.showSodium, sum.entries, state.customFoods]);
  const marked = useMemo(() => new Set(state.entries.map((e) => e.day)), [state.entries]);
  const meals = MEALS.filter((m) => s.meals.includes(m.id) || sum.byMeal[m.id].length > 0);

  const share = () => {
    const lines = [
      `${tr("Kundalik")} · ${dayTitle(day, tr, lang)}`,
      `${sum.food.kcal} / ${budget} ${tr("kkal")}`,
      `${tr("Oqsil")} ${Math.round(sum.food.protein)} g · ${tr("Yog'")} ${Math.round(sum.food.fat)} g · ${tr("Uglevod")} ${Math.round(sum.food.carbs)} g`,
      ...MEALS.filter((m) => sum.byMeal[m.id].length).map(
        (m) => `${m.icon} ${tr(m.label)}: ${sum.byMeal[m.id].map((e) => getFood(e.foodId)?.name[lang] ?? e.name).join(", ")} (${Math.round(sum.byMeal[m.id].reduce((a, e) => a + e.kcal, 0))} ${tr("kkal")})`,
      ),
      `💧 ${sum.waterMl} ml`,
      "BeHealthy",
    ];
    void Share.share({ message: lines.join("\n") });
  };

  const macro = (label: string, value: number, max: number, color: string) => (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={{ color: t.muted, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.8 }}>{label}</Text>
      <Text style={{ color: t.text, fontSize: 17, fontWeight: "800" }}>
        {Math.round(value)}
        <Text style={{ color: t.muted, fontSize: 13, fontWeight: "600" }}> / {Math.round(max)} g</Text>
      </Text>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.card2, overflow: "hidden" }}>
        <View style={{ width: `${Math.min(100, max > 0 ? (value / max) * 100 : 0)}%`, height: 6, borderRadius: 3, backgroundColor: value > max * 1.1 ? t.warn : color }} />
      </View>
    </View>
  );

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }}>
      <Row style={{ justifyContent: "space-between", paddingTop: 6 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 32, fontWeight: "800", letterSpacing: -1 }}>{tr("Kundalik")}</Text>
          <Row style={{ gap: 6 }}>
            <Pressable onPress={() => setDay(shiftDay(day, -1))} hitSlop={10} accessibilityLabel={tr("Oldingi kun")}>
              <Icon name="chevronL" size={16} color={t.muted} />
            </Pressable>
            <Text style={{ color: t.muted, fontSize: 14.5, fontWeight: "600" }}>{dayTitle(day, tr, lang)}</Text>
            {!isToday && (
              <Pressable onPress={() => setDay(shiftDay(day, 1))} hitSlop={10} accessibilityLabel={tr("Keyingi kun")}>
                <Icon name="chevronR" size={16} color={t.muted} />
              </Pressable>
            )}
            {st > 1 && (
              <Row style={{ gap: 3, marginLeft: 6 }}>
                <Icon name="flame" size={14} color={t.warn} />
                <Text style={{ color: t.warn, fontSize: 13, fontWeight: "700" }}>{st}</Text>
              </Row>
            )}
          </Row>
        </View>
        <Row style={{ gap: 10 }}>
          <IconButton name="share" label={tr("Ulashish")} onPress={share} />
          <IconButton name="calendar" label={tr("Kalendar")} onPress={() => setCalendar(true)} />
        </Row>
      </Row>

      <Card style={{ alignItems: "center", gap: 18, paddingVertical: 22 }}>
        {tg?.refeed && <Badge text={tr("REFID KUNI · +{g} g uglevod", { g: s.refeed?.carbs ?? 0 })} color={t.carbs} bg={t.card2} />}
        <DoubleRing kcal={sum.food.kcal} budget={budget} water={sum.waterMl} waterGoal={waterGoal} showWater={s.waterInRing}>
          <Text style={{ color: t.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1.2 }}>{left >= 0 ? tr("QOLDI") : tr("ORTIQCHA")}</Text>
          <Text style={{ color: left >= 0 ? t.text : t.warn, fontSize: 46, fontWeight: "800", letterSpacing: -1.5 }}>{Math.abs(left)}</Text>
          <Text style={{ color: t.muted, fontSize: 14, fontWeight: "600" }}>{tr("kkal")}</Text>
          {s.waterInRing && (
            <Pressable onPress={() => dispatch({ type: "water", day, deltaMl: 250 })} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 }} accessibilityLabel={tr("Bir stakan suv qo'shish")}>
              <Icon name="drop" size={14} color={t.water} />
              <Text style={{ color: t.water, fontWeight: "800", fontSize: 13 }}>{waterPct}%</Text>
            </Pressable>
          )}
        </DoubleRing>
        <Row style={{ gap: 14, alignSelf: "stretch" }}>
          {macro(tr("OQSIL"), sum.food.protein, tg?.protein ?? 0, t.protein)}
          {macro(tr("YOG'"), sum.food.fat, tg?.fat ?? 0, t.fat)}
          {macro(tr("UGL."), sum.food.carbs, tg?.carbs ?? 0, t.carbs)}
        </Row>
        {(s.showFiber || s.showSodium) && (
          <Row style={{ gap: 14, alignSelf: "stretch" }}>
            {s.showFiber && macro(tr("KLETCHATKA"), sum.food.fiber ?? 0, tg?.fiber ?? 25, t.ok)}
            {s.showSodium && (
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={{ color: t.muted, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.8 }}>{tr("NATRIY")}</Text>
                <Text style={{ color: sodium > SODIUM_MAX ? t.warn : t.text, fontSize: 17, fontWeight: "800" }}>
                  {sodium}
                  <Text style={{ color: t.muted, fontSize: 13, fontWeight: "600" }}> / {SODIUM_MAX} mg</Text>
                </Text>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: t.card2, overflow: "hidden" }}>
                  <View style={{ width: `${Math.min(100, (sodium / SODIUM_MAX) * 100)}%`, height: 6, backgroundColor: sodium > SODIUM_MAX ? t.warn : t.water }} />
                </View>
              </View>
            )}
            {!(s.showFiber && s.showSodium) && <View style={{ flex: 1 }} />}
          </Row>
        )}
        <View style={{ alignSelf: "stretch", borderTopWidth: 1, borderTopColor: t.border, paddingTop: 14, flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ color: t.muted, fontWeight: "700" }}>
            {tr("Kaloriya")} · <Text style={{ color: t.text }}>{sum.food.kcal}</Text> / {budget} {tr("kkal")}
          </Text>
          {sum.burned > 0 && <Text style={{ color: t.ok, fontWeight: "700" }}>+{Math.round(sum.burned)} {tr("mashq")}</Text>}
        </View>
        {!s.waterInRing ? null : (
          <Row style={{ gap: 8, alignSelf: "stretch" }}>
            <Icon name="drop" size={16} color={t.water} />
            <Text style={{ color: t.muted, fontWeight: "700", flex: 1 }}>
              {tr("Suv")} · <Text style={{ color: t.text }}>{sum.waterMl}</Text> / {waterGoal} ml
            </Text>
            <Pressable onPress={() => dispatch({ type: "water", day, deltaMl: -250 })} style={{ width: 36, height: 32, borderRadius: 12, backgroundColor: t.card2, alignItems: "center", justifyContent: "center" }} accessibilityLabel={tr("Bir stakan kamaytirish")}>
              <Icon name="minus" size={16} color={t.text} />
            </Pressable>
            <Pressable onPress={() => dispatch({ type: "water", day, deltaMl: 250 })} style={{ paddingHorizontal: 12, height: 32, borderRadius: 12, backgroundColor: t.water, justifyContent: "center" }}>
              <Text style={{ color: "#fff", fontWeight: "800" }}>+250 ml</Text>
            </Pressable>
          </Row>
        )}
      </Card>

      {advice.map((a) => (
        <Row key={a} style={{ backgroundColor: t.accentSoft, borderRadius: 18, padding: 14, gap: 12, alignItems: "flex-start" }}>
          <Icon name="bulb" size={20} color={t.accentStrong} />
          <Text style={{ color: t.text, fontSize: 14, lineHeight: 20, flex: 1 }}>{a}</Text>
        </Row>
      ))}

      <Row style={{ justifyContent: "space-between", marginTop: 4 }}>
        <Text style={{ color: t.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.4 }}>{tr("Ovqatlar")}</Text>
        <Text style={{ color: t.muted, fontWeight: "600" }}>{tr("{n} ta yozuv", { n: sum.entries.length })}</Text>
      </Row>

      {meals.map((m) => {
        const items = sum.byMeal[m.id];
        const kcal = Math.round(items.reduce((a, e) => a + e.kcal, 0));
        const p = items.reduce((a, e) => a + e.protein, 0);
        const f = items.reduce((a, e) => a + e.fat, 0);
        const c = items.reduce((a, e) => a + e.carbs, 0);
        const expanded = open[m.id] ?? items.length > 0;
        const share = Math.round((tg?.calories ?? 2000) * MEAL_SHARE[m.id]);
        return (
          <Card key={m.id} style={{ padding: 16 }}>
            <Row style={{ gap: 12 }}>
              <Pressable onPress={() => setOpen({ ...open, [m.id]: !expanded })} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: t.card2, alignItems: "center", justifyContent: "center" }}>
                  <Icon name={MEAL_ICON[m.id]} size={22} color={t.accentStrong} />
                </View>
                <View style={{ flex: 1 }}>
                  <Row style={{ gap: 6 }}>
                    <Text style={{ color: t.text, fontSize: 17, fontWeight: "800" }}>{tr(m.label)}</Text>
                    <Icon name={expanded ? "chevronD" : "chevronR"} size={16} color={t.faint} />
                  </Row>
                  <Text style={{ color: t.muted, fontSize: 13, marginTop: 2 }}>
                    {items.length ? (
                      <>
                        <Text style={{ color: t.text, fontWeight: "700" }}>{kcal}</Text> {tr("kkal")} · <Text style={{ color: t.protein }}>{Math.round(p)}</Text> · <Text style={{ color: t.fat }}>{Math.round(f)}</Text> · <Text style={{ color: t.carbs }}>{Math.round(c)}</Text>
                      </>
                    ) : (
                      tr("Tavsiya ~{k} kkal", { k: share })
                    )}
                  </Text>
                </View>
              </Pressable>
              <Pressable onPress={() => onAdd(m.id)} accessibilityLabel={tr("{meal}ga qo'shish", { meal: tr(m.label) })} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: t.accentSoft, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
                <Icon name="plus" size={22} color={t.accentStrong} stroke={2.6} />
              </Pressable>
            </Row>
            {expanded && items.length === 0 && (
              <View style={{ marginTop: 12, gap: 8 }}>
                <Row style={{ gap: 8, alignItems: "flex-start" }}>
                  <Icon name="bulb" size={16} color={t.faint} />
                  <Text style={{ color: t.muted, fontSize: 13, lineHeight: 18, flex: 1 }}>{tr(MEAL_TIP[m.id])}</Text>
                </Row>
                {yesterday.byMeal[m.id].length > 0 && (
                  <Pressable onPress={() => dispatch({ type: "copyMeal", fromDay: shiftDay(day, -1), toDay: day, meal: m.id })} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: t.card2 }}>
                    <Icon name="copy" size={16} color={t.accentStrong} />
                    <Text style={{ color: t.text, fontWeight: "700", flex: 1 }} numberOfLines={1}>
                      {tr("Kechagidek")}: {yesterday.byMeal[m.id].map((e) => getFood(e.foodId)?.name[lang] ?? e.name).join(", ")}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
            {expanded &&
              items.map((e) => (
                <Pressable key={e.id} onPress={() => setSelected(selected === e.id ? null : e.id)}>
                  <Row style={{ justifyContent: "space-between", paddingVertical: 11, borderTopWidth: 1, borderTopColor: t.border, marginTop: 10 }}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ color: t.text, fontSize: 15, fontWeight: "700" }}>{getFood(e.foodId)?.name[lang] ?? e.name}</Text>
                      <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 2 }}>
                        {e.unit === "g" || e.unit === "ml" ? `${e.grams} ${e.unit}` : `${formatUnit(e.unit, e.quantity, lang)} · ${e.grams} g`} · {tr("O")} {Math.round(e.protein)} · {tr("Y")} {Math.round(e.fat)} · {tr("U")} {Math.round(e.carbs)}
                      </Text>
                    </View>
                    {selected === e.id ? (
                      <Pressable onPress={() => dispatch({ type: "removeEntry", id: e.id })} style={{ backgroundColor: t.warnSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
                        <Text style={{ color: t.warn, fontWeight: "800" }}>{tr("O'chirish")}</Text>
                      </Pressable>
                    ) : (
                      <Text style={{ color: t.text, fontWeight: "800", fontSize: 16 }}>{Math.round(e.kcal)}</Text>
                    )}
                  </Row>
                </Pressable>
              ))}
            {expanded && items.length > 1 && (
              <Pressable onPress={() => dispatch({ type: "saveMeal", name: `${tr(m.label)}: ${getFood(items[0]!.foodId)?.name[lang] ?? items[0]!.name}`, text: items.map((e) => e.input).join(", ") })} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 }} hitSlop={6}>
                <Icon name="star" size={15} color={state.savedMeals.some((x) => x.text === items.map((e) => e.input).join(", ")) ? t.fat : t.faint} />
                <Text style={{ color: t.muted, fontSize: 13, fontWeight: "700" }}>
                  {state.savedMeals.some((x) => x.text === items.map((e) => e.input).join(", ")) ? tr("Sevimlilarda") : tr("Sevimli ovqatga saqlash")}
                </Text>
              </Pressable>
            )}
          </Card>
        );
      })}

      <ScoreCard day={day} isToday={isToday} />
      <MicrosCard day={day} />
      <StepsCard day={day} isToday={isToday} />
      {isToday && <FastingCard />}
      {isToday && <MenuCta onMenu={onMenu} />}

      <Sheet visible={calendar} onClose={() => setCalendar(false)} title={tr("Kunni tanlang")}>
        <MonthCalendar
          start={day}
          maxDay={dayKey()}
          marked={marked}
          onPick={(d) => {
            setDay(d);
            setCalendar(false);
          }}
        />
        {!isToday && (
          <Pressable onPress={() => (setDay(dayKey()), setCalendar(false))} style={{ alignSelf: "center", padding: 8 }}>
            <Text style={{ color: t.accentStrong, fontWeight: "800" }}>{tr("Bugunga qaytish")}</Text>
          </Pressable>
        )}
      </Sheet>
    </ScrollView>
  );
}
