import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import type { Sex } from "@ozginbol/core";
import { FAT_CATEGORY_LABELS, bodyComposition, fatCategory, measurementError, monthDay } from "@ozginbol/core";
import { Badge, Bars, FooterButtons, LineChart, MonthCalendar, Ruler, Sheet } from "../components/kit";
import { Card, ChoiceCard, Chip, Group, Icon, IconButton, ListRow, Row, SectionLabel, UnitInput } from "../components/ui";
import { dayKey, shiftDay, targetsFor, weekday, type Refeed } from "../diary";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";
import { FatScale, TapeFields } from "./Wizard";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (n: number) => Math.round(n).toLocaleString("ru-RU");
const WEEKDAYS = [
  { d: 1, l: "Du" },
  { d: 2, l: "Se" },
  { d: 3, l: "Ch" },
  { d: 4, l: "Pa" },
  { d: 5, l: "Ju" },
  { d: 6, l: "Sh" },
  { d: 0, l: "Ya" },
];

function WeightSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, dispatch } = useDiary();
  const { tr } = useT();
  const [kg, setKg] = useState(state.profile?.weightKg ?? 70);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={tr("Bugungi vazn")}
      subtitle={tr("Ertalab, nonushtadan oldin tortilgani eng aniq.")}
      footer={<FooterButtons cancel={tr("Bekor qilish")} ok={tr("Saqlash")} onCancel={onClose} onOk={() => (dispatch({ type: "weight", day: dayKey(), kg }), onClose())} />}
    >
      <Ruler value={kg} onChange={setKg} min={30} max={250} step={0.1} per={10} unit={tr("kg")} />
    </Sheet>
  );
}

export function BodyFatSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr } = useT();
  const p = state.profile;
  const last = state.measurements[state.measurements.length - 1];
  const [sex, setSex] = useState<Sex>(p?.sex ?? "male");
  const [height, setHeight] = useState(p?.heightCm ?? 172);
  const [waist, setWaist] = useState(last ? String(last.waistCm) : "");
  const [neck, setNeck] = useState(last ? String(last.neckCm) : "");
  const [hip, setHip] = useState(last?.hipCm ? String(last.hipCm) : "");
  const n = (s: string) => parseFloat(s.replace(",", "."));
  const weight = p?.weightKg ?? 70;
  const tape = n(waist) > 0 && n(neck) > 0 && (sex === "male" || n(hip) > 0) ? { neckCm: n(neck), waistCm: n(waist), ...(sex === "female" ? { hipCm: n(hip) } : {}) } : null;
  const m = tape ? { sex, age: p?.age, heightCm: height, weightKg: weight, ...tape } : null;
  const ok = !!m && !measurementError(m);
  const save = () => {
    if (!m || !ok || !tape) return;
    const c = bodyComposition(m);
    if (p && (p.sex !== sex || p.heightCm !== height)) dispatch({ type: "setProfile", profile: { ...p, sex, heightCm: height } });
    dispatch({ type: "measure", m: { day: dayKey(), ...tape, weightKg: weight, bodyFatPct: c.bodyFatPct } });
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} full title={tr("Tana yog'i")} subtitle={tr("AQSh harbiy-dengiz usuli: santimetr lenta bilan")} footer={<FooterButtons cancel={tr("Bekor qilish")} ok={tr("Saqlash")} onCancel={onClose} onOk={save} disabled={!ok} />}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <ChoiceCard title={tr("Erkak")} icon="male" active={sex === "male"} onPress={() => setSex("male")} />
        <ChoiceCard title={tr("Ayol")} icon="female" active={sex === "female"} onPress={() => setSex("female")} />
      </View>
      <SectionLabel>{tr("Bo'y")}</SectionLabel>
      <Ruler value={height} onChange={setHeight} min={120} max={220} step={1} per={10} unit={tr("sm")} />
      <TapeFields sex={sex} heightCm={height} weightKg={weight} age={p?.age ?? 30} waist={waist} neck={neck} hip={hip} setWaist={setWaist} setNeck={setNeck} setHip={setHip} />
      <Text style={{ color: t.faint, fontSize: 12.5 }}>{tr("Vazn: {kg} kg (profildan)", { kg: weight })}</Text>
    </Sheet>
  );
}

/** Pencil on "Kunlik me'yor": own numbers from a chosen day, and refeed days. */
function TargetSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr, lang } = useT();
  const cur = targetsFor(state, dayKey());
  const [kcal, setKcal] = useState(String(cur?.calories ?? ""));
  const [p, setP] = useState(String(cur?.protein ?? ""));
  const [f, setF] = useState(String(cur?.fat ?? ""));
  const [c, setC] = useState(String(cur?.carbs ?? ""));
  const [from, setFrom] = useState(dayKey());
  const [pick, setPick] = useState(false);
  const rf = state.settings.refeed;
  const [days, setDays] = useState<number[]>(rf?.weekdays ?? []);
  const [extra, setExtra] = useState(String(rf?.carbs ?? 100));
  const n = (s: string) => parseFloat(s.replace(",", "."));
  const fromMacros = [n(p), n(f), n(c)].every(Number.isFinite) ? Math.round(4 * n(p) + 9 * n(f) + 4 * n(c)) : null;
  const valid = n(kcal) >= 800 && n(kcal) <= 6000 && n(p) >= 0 && n(f) >= 0 && n(c) >= 0;
  const [, mm, dd] = from.split("-").map(Number) as [number, number, number];

  const save = () => {
    if (!valid) return;
    dispatch({ type: "plan", plan: { from, calories: Math.round(n(kcal)), protein: Math.round(n(p)), fat: Math.round(n(f)), carbs: Math.round(n(c)) } });
    const refeed: Refeed | null = days.length && n(extra) > 0 ? { weekdays: days, carbs: Math.round(n(extra)) } : null;
    dispatch({ type: "settings", patch: { refeed } });
    onClose();
  };
  const field = (label: string, color: string, v: string, set: (x: string) => void, unit: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={{ color: t.text, fontSize: 16, fontWeight: "700", flex: 1 }}>{label}</Text>
      <View style={{ width: 140 }}>
        <UnitInput value={v} onChangeText={set} unit={unit} accessibilityLabel={label} />
      </View>
    </View>
  );

  return (
    <Sheet visible={visible} onClose={onClose} full title={tr("Kunlik me'yorni o'zgartirish")} subtitle={tr("Trener bergan raqamlar yoki o'zingizniki")} footer={<FooterButtons cancel={tr("Bekor qilish")} ok={tr("Saqlash")} onCancel={onClose} onOk={save} disabled={!valid} />}>
      <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 14, gap: 10 }}>
        {field(tr("Kaloriya"), t.accent, kcal, setKcal, tr("kkal"))}
        {field(tr("Oqsil"), t.protein, p, setP, "g")}
        {field(tr("Yog'"), t.fat, f, setF, "g")}
        {field(tr("Uglevod"), t.carbs, c, setC, "g")}
        {fromMacros !== null && (
          <Pressable onPress={() => setKcal(String(fromMacros))}>
            <Text style={{ color: Math.abs(fromMacros - n(kcal)) > 50 ? t.warn : t.muted, fontSize: 13 }}>
              {tr("Makrolardan: {k} kkal", { k: fromMacros })}
              {Math.abs(fromMacros - n(kcal)) > 50 ? ` · ${tr("bosing, shuni olaman")}` : ""}
            </Text>
          </Pressable>
        )}
      </View>

      <SectionLabel>{tr("Qaysi kundan")}</SectionLabel>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        <Chip label={tr("Bugundan")} active={from === dayKey()} onPress={() => setFrom(dayKey())} />
        <Chip label={tr("Ertadan")} active={from === shiftDay(dayKey(), 1)} onPress={() => setFrom(shiftDay(dayKey(), 1))} />
        <Chip label={`${tr("Sana")}: ${monthDay(dd, mm, lang)}`} active={pick} onPress={() => setPick(!pick)} />
      </View>
      {pick && <MonthCalendar start={from} maxDay={shiftDay(dayKey(), 60)} onPick={(d) => (setFrom(d), setPick(false))} />}
      <Text style={{ color: t.faint, fontSize: 12.5 }}>{tr("Oldingi kunlar eski me'yor bilan qoladi, statistika buzilmaydi.")}</Text>

      <SectionLabel style={{ marginTop: 6 }}>{tr("Refid kunlari")}</SectionLabel>
      <Text style={{ color: t.muted, fontSize: 13, lineHeight: 18 }}>{tr("Dietada haftada 1-2 kun uglevodni oshirish: kuch va gormonlarni tiklaydi. Shu kunlari me'yorga uglevod qo'shiladi.")}</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {WEEKDAYS.map((w) => {
          const on = days.includes(w.d);
          return (
            <Pressable key={w.d} onPress={() => setDays(on ? days.filter((x) => x !== w.d) : [...days, w.d])} style={{ flex: 1, height: 44, borderRadius: 14, backgroundColor: on ? t.carbs : t.card, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: on ? "#fff" : t.text, fontWeight: "800" }}>{tr(w.l)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Text style={{ color: t.text, fontWeight: "700", flex: 1 }}>{tr("Qo'shimcha uglevod")}</Text>
        <View style={{ width: 140 }}>
          <UnitInput value={extra} onChangeText={setExtra} unit="g" />
        </View>
      </View>
      {state.settings.plans.some((x) => !x.auto) && (
        <Pressable onPress={() => (dispatch({ type: "plan", plan: { from: dayKey(), auto: true, calories: 0, protein: 0, fat: 0, carbs: 0 } }), onClose())} style={{ alignSelf: "center", padding: 8 }}>
          <Text style={{ color: t.accentStrong, fontWeight: "800" }}>{tr("Avtomatik hisobga qaytarish")}</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

export default function Profile({ onWizard, onStats, onMyFoods, onTraining, onPhotos, onMenu }: { onWizard: () => void; onStats: () => void; onMyFoods: () => void; onTraining: () => void; onPhotos: () => void; onMenu: () => void }) {
  const t = useTheme();
  const { state } = useDiary();
  const { tr, lang } = useT();
  const [weightOpen, setWeightOpen] = useState(false);
  const [fatOpen, setFatOpen] = useState(false);
  const [targetOpen, setTargetOpen] = useState(false);
  const p = state.profile!;
  const today = dayKey();
  const tg = targetsFor(state, today)!;
  const todayW = state.weights.find((w) => w.day === today);
  const prevW = [...state.weights].reverse().find((w) => w.day < today);
  const days30 = Array.from({ length: 30 }, (_, i) => shiftDay(today, i - 29));
  const wSeries = days30.map((d) => state.weights.find((w) => w.day === d)?.kg ?? null);
  const firstW = state.weights.find((w) => w.day >= days30[0]!);
  const lastW = state.weights[state.weights.length - 1];
  const change = firstW && lastW && firstW !== lastW ? Math.round((lastW.kg - firstW.kg) * 10) / 10 : null;
  const days7 = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
  const steps7 = days7.map((d) => state.steps[d] ?? 0);
  const stepsToday = state.steps[today] ?? 0;
  const goal = state.settings.stepGoal;
  const pcal = tg.protein * 4, fcal = tg.fat * 9, ccal = tg.carbs * 4;
  const sumcal = pcal + fcal + ccal || 1;
  const plan = [...state.settings.plans].reverse().find((x) => x.from <= today);
  const lastM = state.measurements[state.measurements.length - 1];
  const bf = p.bodyFatPct;
  const sexLabel = tr(p.sex === "male" ? "Erkak" : "Ayol");

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }}>
      <Row style={{ gap: 14, paddingTop: 6 }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: t.accent, alignItems: "center", justifyContent: "center" }}>
          <Icon name={p.sex === "male" ? "male" : "female"} size={28} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.8 }}>{tr("Profil")}</Text>
          <Text style={{ color: t.muted, fontSize: 14 }}>
            {sexLabel} · {tr("{n} yosh", { n: p.age })} · {p.heightCm} {tr("sm")}
          </Text>
        </View>
        <IconButton name="chart" label={tr("Statistika")} onPress={onStats} />
      </Row>

      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: t.accentSoft, alignItems: "center", justifyContent: "center" }}>
          <Icon name="scale" size={24} color={t.accentStrong} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.muted, fontSize: 13, fontWeight: "700" }}>{tr("Bugungi vazn")}</Text>
          <Text style={{ color: t.text, fontSize: 24, fontWeight: "800" }}>
            {todayW ? todayW.kg.toFixed(1) : "—"} <Text style={{ fontSize: 14, color: t.muted }}>{tr("kg")}</Text>
          </Text>
          {todayW && prevW && (
            <Text style={{ color: todayW.kg <= prevW.kg ? t.ok : t.warn, fontSize: 12.5, fontWeight: "700" }}>
              {todayW.kg - prevW.kg > 0 ? "+" : ""}
              {(todayW.kg - prevW.kg).toFixed(1)} {tr("kg")} · {tr("oldingisiga nisbatan")}
            </Text>
          )}
          {!todayW && <Text style={{ color: t.faint, fontSize: 12.5 }}>{tr("Oxirgi: {kg} kg", { kg: (lastW?.kg ?? p.weightKg).toFixed(1) })}</Text>}
        </View>
        <Pressable onPress={() => setWeightOpen(true)} style={{ height: 44, paddingHorizontal: 18, borderRadius: 14, backgroundColor: t.accent, justifyContent: "center" }}>
          <Text style={{ color: "#fff", fontWeight: "800" }}>{tr("Kiritish")}</Text>
        </Pressable>
      </Card>

      <Card style={{ gap: 14 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <SectionLabel>{tr("Kunlik me'yor")}</SectionLabel>
          <Row style={{ gap: 8 }}>
            <IconButton name="pencil" size={38} label={tr("Qo'lda o'zgartirish")} onPress={() => setTargetOpen(true)} />
            <IconButton name="refresh" size={38} label={tr("Qayta hisoblash")} onPress={onWizard} />
          </Row>
        </Row>
        <Text style={{ color: t.text, fontSize: 40, fontWeight: "800", letterSpacing: -1.2 }}>
          {fmt(tg.calories)} <Text style={{ fontSize: 15, color: t.muted, fontWeight: "600" }}>{tr("kuniga kkal")}</Text>
        </Text>
        {(tg.manual || state.settings.refeed) && (
          <Row style={{ gap: 6, flexWrap: "wrap" }}>
            {tg.manual && plan && <Badge text={tr("QO'LDA · {d} DAN", { d: monthDay(Number(plan.from.slice(8)), Number(plan.from.slice(5, 7)), lang).toUpperCase() })} color={t.accentStrong} bg={t.accentSoft} />}
            {state.settings.refeed && <Badge text={tr("REFID: {d}", { d: WEEKDAYS.filter((w) => state.settings.refeed!.weekdays.includes(w.d)).map((w) => tr(w.l)).join(", ") })} color={t.carbs} bg={t.card2} />}
          </Row>
        )}
        <View style={{ flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden", gap: 3 }}>
          <View style={{ flex: pcal, backgroundColor: t.protein }} />
          <View style={{ flex: fcal, backgroundColor: t.fat }} />
          <View style={{ flex: ccal, backgroundColor: t.carbs }} />
        </View>
        <Row style={{ gap: 10 }}>
          {[
            [tr("Oqsil"), tg.protein, pcal, t.protein],
            [tr("Yog'"), tg.fat, fcal, t.fat],
            [tr("Uglevod"), tg.carbs, ccal, t.carbs],
          ].map(([l, g, cal, col]) => (
            <View key={l as string} style={{ flex: 1, backgroundColor: t.card2, borderRadius: 16, padding: 12, gap: 2 }}>
              <Row style={{ gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col as string }} />
                <Text style={{ color: t.muted, fontSize: 12.5, fontWeight: "700" }}>{l as string}</Text>
              </Row>
              <Text style={{ color: t.text, fontSize: 20, fontWeight: "800" }}>
                {g as number}
                <Text style={{ fontSize: 13, color: t.muted }}> g</Text>
              </Text>
              <Text style={{ color: t.faint, fontSize: 12, fontWeight: "700" }}>{Math.round(((cal as number) / sumcal) * 100)}%</Text>
            </View>
          ))}
        </Row>
      </Card>

      <Card style={{ gap: 10 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <SectionLabel>{tr("Vazn")}</SectionLabel>
          {change !== null && <Badge text={`${change > 0 ? "+" : ""}${change} ${tr("kg")} · 30 ${tr("kun")}`} color={change <= 0 ? t.ok : t.warn} bg={change <= 0 ? t.okSoft : t.warnSoft} />}
        </Row>
        <Text style={{ color: t.text, fontSize: 26, fontWeight: "800" }}>
          {(lastW?.kg ?? p.weightKg).toFixed(1)} <Text style={{ fontSize: 14, color: t.muted }}>{tr("kg")}</Text>
          {p.targetWeightKg ? <Text style={{ fontSize: 14, color: t.muted }}> · {tr("maqsad {kg} kg", { kg: p.targetWeightKg })}</Text> : null}
        </Text>
        {wSeries.filter((x) => x !== null).length > 1 ? (
          <LineChart values={wSeries} color={t.accent2} target={p.targetWeightKg} />
        ) : (
          <Text style={{ color: t.faint, fontSize: 13 }}>{tr("Grafik uchun bir necha kun vazn kiriting.")}</Text>
        )}
      </Card>

      <Card style={{ gap: 10 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <SectionLabel>{tr("Qadamlar")}</SectionLabel>
          <Text style={{ color: t.ok, fontWeight: "800" }}>{Math.round((stepsToday / goal) * 100)}%</Text>
        </Row>
        <Text style={{ color: t.text, fontSize: 26, fontWeight: "800" }}>
          {fmt(stepsToday)} <Text style={{ fontSize: 14, color: t.muted }}>{tr("/ {g} tadan", { g: fmt(goal) })}</Text>
        </Text>
        <Bars values={steps7} color={t.ok} goal={goal} height={80} labels={days7.map((d) => tr(["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"][weekday(d)]!))} />
      </Card>

      <Pressable onPress={() => setFatOpen(true)}>
        <Card style={{ gap: 10 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <SectionLabel>{tr("Tana yog'i")}</SectionLabel>
            {bf ? <Badge text={cap(tr(FAT_CATEGORY_LABELS[fatCategory(p.sex, bf)]))} color={t.accentStrong} bg={t.accentSoft} /> : <Icon name="chevronR" size={18} color={t.faint} />}
          </Row>
          {bf ? (
            <>
              <Text style={{ color: t.text, fontSize: 26, fontWeight: "800" }}>
                {bf}
                <Text style={{ fontSize: 14, color: t.muted }}> %</Text>
                {lastM && <Text style={{ fontSize: 13, color: t.faint }}> · {tr("bel {w} sm, bo'yin {n} sm", { w: lastM.waistCm, n: lastM.neckCm })}</Text>}
              </Text>
              <FatScale pct={bf} sex={p.sex} />
            </>
          ) : (
            <Text style={{ color: t.muted }}>{tr("Bel va bo'yin aylanasini o'lchang: yog' foizi va me'yor aniqroq chiqadi.")}</Text>
          )}
        </Card>
      </Pressable>

      <Group>
        <ListRow icon="star" title={tr("Mahsulotlarim")} subtitle={tr("{n} ta o'z mahsulot va taom", { n: state.customFoods.length })} onPress={onMyFoods} right={<Icon name="chevronR" size={18} color={t.faint} />} />
        <ListRow icon="dumbbell" title={tr("Mashqlar")} subtitle={tr("Reja, mashqlar kutubxonasi, yoqilgan kaloriya")} onPress={onTraining} right={<Icon name="chevronR" size={18} color={t.faint} />} />
        <ListRow icon="menu" title={tr("Kunlik menyu")} subtitle={tr("Me'yoringizga mos tayyor menyu")} onPress={onMenu} right={<Icon name="chevronR" size={18} color={t.faint} />} />
        <ListRow icon="camera" title={tr("Progress fotolar")} subtitle={tr("{n} ta rasm, oldin va keyin", { n: state.photos.length })} onPress={onPhotos} right={<Icon name="chevronR" size={18} color={t.faint} />} last />
      </Group>

      <WeightSheet key={`w${weightOpen}`} visible={weightOpen} onClose={() => setWeightOpen(false)} />
      <BodyFatSheet key={`b${fatOpen}`} visible={fatOpen} onClose={() => setFatOpen(false)} />
      <TargetSheet key={`t${targetOpen}`} visible={targetOpen} onClose={() => setTargetOpen(false)} />
    </ScrollView>
  );
}
