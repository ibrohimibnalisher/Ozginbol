import { useMemo, useState } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { getFood, monthDay } from "@ozginbol/core";
import { Badge, Bars, FooterButtons, LineChart, MonthCalendar, Sheet, ToggleRow } from "../components/kit";
import { Card, Icon, IconButton, PillTabs, Row, SectionLabel, type IconName } from "../components/ui";
import { MEALS, STAT_CARDS, dayKey, shiftDay, summarize, targetsFor, weekday, type StatCard } from "../diary";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";

type Mode = "7" | "30" | "90" | "week" | "custom";
const CARD_INFO: Record<StatCard, { title: string; icon: IconName }> = {
  kcal: { title: "Kaloriya", icon: "flame" },
  weight: { title: "Vazn", icon: "scale" },
  macros: { title: "Makro · kuniga", icon: "chart" },
  meals: { title: "Ovqatlar", icon: "utensils" },
  water: { title: "Suv", icon: "drop" },
  steps: { title: "Qadamlar", icon: "steps" },
  streak: { title: "Intizom", icon: "trophy" },
  bodyfat: { title: "Tana yog'i", icon: "ruler" },
  top: { title: "Tez-tez yeyiladigan", icon: "star" },
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const fmt = (n: number) => Math.round(n).toLocaleString("ru-RU");
const daysBetween = (a: string, b: string) => {
  const out: string[] = [];
  for (let d = a; d <= b; d = shiftDay(d, 1)) out.push(d);
  return out;
};

export default function Stats({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr, lang } = useT();
  const today = dayKey();
  const [mode, setMode] = useState<Mode>("7");
  const [range, setRange] = useState<{ from: string; to: string }>({ from: shiftDay(today, -6), to: today });
  const [pickOpen, setPickOpen] = useState(false);
  const [draft, setDraft] = useState<{ a: string; b?: string }>({ a: shiftDay(today, -6), b: today });
  const [cardsOpen, setCardsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const hidden = state.settings.hiddenStats ?? [];

  const { from, to } = mode === "custom" ? range : { from: shiftDay(today, mode === "week" ? -83 : -(Number(mode) - 1)), to: today };
  const days = useMemo(() => daysBetween(from, to), [from, to]);
  const sums = useMemo(() => days.map((d) => summarize(state, d)), [state, days]);
  const logged = sums.filter((s) => s.entries.length);
  const tgs = useMemo(() => days.map((d) => targetsFor(state, d)), [state, days]);
  const md = (d: string) => monthDay(Number(d.slice(8)), Number(d.slice(5, 7)), lang);

  /** Bars: per day, or per week (average of logged days) in weekly mode. */
  const buckets = useMemo(() => {
    if (mode !== "week") return days.map((d, i) => ({ label: days.length <= 7 ? tr(["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"][weekday(d)]!) : "", idx: [i] }));
    const out: { label: string; idx: number[] }[] = [];
    for (let i = 0; i < days.length; i += 7) out.push({ label: String(out.length + 1), idx: Array.from({ length: Math.min(7, days.length - i) }, (_, k) => i + k) });
    return out;
  }, [mode, days, tr]);
  const per = (f: (i: number) => number, onlyLogged = true) =>
    buckets.map((b) => {
      const ix = onlyLogged ? b.idx.filter((i) => sums[i]!.entries.length) : b.idx;
      return avg(ix.map(f));
    });

  const kcalAvg = avg(logged.map((s) => s.food.kcal));
  const tgAvg = avg(tgs.filter(Boolean).map((x) => x!.calories));
  const onTarget = sums.filter((s, i) => s.entries.length && tgs[i] && Math.abs(s.food.kcal - tgs[i]!.calories - s.burned) <= tgs[i]!.calories * 0.1).length;
  const pAvg = avg(logged.map((s) => s.food.protein));
  const fAvg = avg(logged.map((s) => s.food.fat));
  const cAvg = avg(logged.map((s) => s.food.carbs));
  const mealK = MEALS.map((m) => ({ m, k: logged.reduce((a, s) => a + s.byMeal[m.id].reduce((x, e) => x + e.kcal, 0), 0) }));
  const mealTotal = mealK.reduce((a, x) => a + x.k, 0) || 1;
  const waterDays = days.map((d) => state.water[d] ?? 0);
  const waterAvg = avg(waterDays.filter((w) => w > 0));
  const waterGoal = tgs[tgs.length - 1]?.waterMl ?? 2000;
  const stepDays = days.map((d) => state.steps[d] ?? 0);
  const stepAvg = avg(stepDays.filter((s) => s > 0));
  const wSeries = days.map((d) => state.weights.find((w) => w.day === d)?.kg ?? null);
  const wIn = state.weights.filter((w) => w.day >= from && w.day <= to);
  const wChange = wIn.length > 1 ? Math.round((wIn[wIn.length - 1]!.kg - wIn[0]!.kg) * 10) / 10 : null;
  const mIn = state.measurements.filter((m) => m.day >= from && m.day <= to);
  const mLast = [...state.measurements].reverse().find((m) => m.day <= to);
  const bfChange = mIn.length > 1 ? Math.round((mIn[mIn.length - 1]!.bodyFatPct - mIn[0]!.bodyFatPct) * 10) / 10 : null;
  let run = 0, best = 0;
  for (const s of sums) {
    run = s.entries.length ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const top = useMemo(() => {
    const n = new Map<string, { c: number; k: number; name: string }>();
    for (const s of logged) for (const e of s.entries) {
      const x = n.get(e.foodId) ?? { c: 0, k: 0, name: getFood(e.foodId)?.name[lang] ?? e.name };
      n.set(e.foodId, { ...x, c: x.c + 1, k: x.k + e.kcal });
    }
    return [...n.values()].sort((a, b) => b.c - a.c).slice(0, 5);
  }, [logged, lang]);

  const title = mode === "week" ? tr("Haftalik · 12 hafta") : `${md(from)} – ${md(to)}`;

  const pdf = async () => {
    setBusy(true);
    try {
      const rows = sums
        .filter((s) => s.entries.length)
        .map((s, i) => `<tr><td>${md(s.day)}</td><td>${s.food.kcal}</td><td>${Math.round(s.food.protein)}</td><td>${Math.round(s.food.fat)}</td><td>${Math.round(s.food.carbs)}</td><td>${state.water[s.day] ?? 0}</td><td>${state.weights.find((w) => w.day === s.day)?.kg ?? ""}</td><td>${tgs[days.indexOf(s.day)]?.calories ?? ""}</td></tr>`)
        .join("");
      const html = `<html><head><meta charset="utf-8"><style>body{font-family:sans-serif;padding:24px;color:#0b1530}h1{margin:0}p{color:#56627f}table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}td,th{border-bottom:1px solid #e1e7f2;padding:6px;text-align:left}th{background:#eef1f8}.k{display:inline-block;margin:8px 16px 0 0}.k b{font-size:20px;display:block}</style></head><body>
<h1>BeHealthy · ${tr("Statistika")}</h1><p>${title}</p>
<div class="k"><b>${fmt(kcalAvg)}</b>${tr("kkal/kun o'rtacha")}</div>
<div class="k"><b>${fmt(tgAvg)}</b>${tr("me'yor")}</div>
<div class="k"><b>${onTarget}/${days.length}</b>${tr("me'yorda kunlar")}</div>
<div class="k"><b>${Math.round(pAvg)} / ${Math.round(fAvg)} / ${Math.round(cAvg)} g</b>${tr("Oqsil")} / ${tr("Yog'")} / ${tr("Uglevod")}</div>
<div class="k"><b>${wChange === null ? "—" : `${wChange > 0 ? "+" : ""}${wChange} kg`}</b>${tr("Vazn")}</div>
<div class="k"><b>${fmt(stepAvg)}</b>${tr("Qadamlar")}</div>
<table><tr><th>${tr("Sana")}</th><th>${tr("Kkal")}</th><th>${tr("O")}</th><th>${tr("Y")}</th><th>${tr("U")}</th><th>${tr("Suv")}, ml</th><th>${tr("Vazn")}</th><th>${tr("Me'yor")}</th></tr>${rows}</table>
</body></html>`;
      if (Platform.OS === "web") return void (await Print.printAsync({ html }));
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: tr("Hisobot PDF") });
    } finally {
      setBusy(false);
    }
  };

  const big = (v: string, unit: string, sub?: string) => (
    <View>
      <Text style={{ color: t.text, fontSize: 26, fontWeight: "800", letterSpacing: -0.6 }}>
        {v} <Text style={{ fontSize: 14, color: t.muted, fontWeight: "600" }}>{unit}</Text>
      </Text>
      {sub ? <Text style={{ color: t.muted, fontSize: 12.5 }}>{sub}</Text> : null}
    </View>
  );
  const head = (c: StatCard, right?: React.ReactNode) => (
    <Row style={{ justifyContent: "space-between" }}>
      <Row style={{ gap: 8 }}>
        <Icon name={CARD_INFO[c].icon} size={16} color={t.faint} />
        <SectionLabel>{tr(CARD_INFO[c].title)}</SectionLabel>
      </Row>
      {right}
    </Row>
  );

  const card: Record<StatCard, () => React.ReactNode> = {
    kcal: () => (
      <>
        {head("kcal", <Badge text={tr("{n} kun me'yorda", { n: onTarget })} color={t.ok} bg={t.okSoft} />)}
        {big(fmt(kcalAvg), tr("kkal/kun"), tr("me'yor {k} · {n} kun yozilgan", { k: fmt(tgAvg), n: logged.length }))}
        <Bars values={per((i) => sums[i]!.food.kcal)} color={t.accent2} goal={tgAvg || undefined} labels={buckets.length <= 12 ? buckets.map((b) => b.label) : undefined} />
      </>
    ),
    weight: () => (
      <>
        {head("weight", wChange !== null ? <Badge text={`${wChange > 0 ? "+" : ""}${wChange} ${tr("kg")}`} color={wChange <= 0 ? t.ok : t.warn} bg={wChange <= 0 ? t.okSoft : t.warnSoft} /> : undefined)}
        {big(wIn.length ? wIn[wIn.length - 1]!.kg.toFixed(1) : "—", tr("kg"), wIn.length ? tr("{n} marta tortilgan", { n: wIn.length }) : tr("Bu davrda vazn kiritilmagan"))}
        {wSeries.filter((x) => x !== null).length > 1 && <LineChart values={wSeries} color={t.accent2} target={state.profile?.targetWeightKg} />}
      </>
    ),
    macros: () => {
      const tot = pAvg * 4 + fAvg * 9 + cAvg * 4 || 1;
      return (
        <>
          {head("macros")}
          <Row style={{ gap: 10 }}>
            {[
              [tr("Oqsil"), pAvg, pAvg * 4, t.protein],
              [tr("Yog'"), fAvg, fAvg * 9, t.fat],
              [tr("Uglevod"), cAvg, cAvg * 4, t.carbs],
            ].map(([l, g, k, c]) => (
              <View key={l as string} style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c as string, fontWeight: "800", fontSize: 12.5 }}>{l as string}</Text>
                <Text style={{ color: t.text, fontSize: 20, fontWeight: "800" }}>
                  {Math.round(g as number)}
                  <Text style={{ fontSize: 12, color: t.muted }}> g</Text>
                </Text>
                <Text style={{ color: t.faint, fontSize: 12, fontWeight: "700" }}>{Math.round(((k as number) / tot) * 100)}%</Text>
              </View>
            ))}
          </Row>
          <View style={{ flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden", gap: 2 }}>
            <View style={{ flex: pAvg * 4 || 1, backgroundColor: t.protein }} />
            <View style={{ flex: fAvg * 9 || 1, backgroundColor: t.fat }} />
            <View style={{ flex: cAvg * 4 || 1, backgroundColor: t.carbs }} />
          </View>
        </>
      );
    },
    meals: () => (
      <>
        {head("meals")}
        {mealK.map(({ m, k }) => (
          <View key={m.id} style={{ gap: 4 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text style={{ color: t.text, fontWeight: "700" }}>{tr(m.label)}</Text>
              <Text style={{ color: t.muted, fontWeight: "700" }}>{Math.round((k / mealTotal) * 100)}%</Text>
            </Row>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: t.card2 }}>
              <View style={{ width: `${(k / mealTotal) * 100}%`, height: 6, borderRadius: 3, backgroundColor: t.accent2 }} />
            </View>
          </View>
        ))}
      </>
    ),
    water: () => (
      <>
        {head("water")}
        {big(fmt(waterAvg), tr("ml/kun"), tr("maqsad {g} ml", { g: fmt(waterGoal) }))}
        <Bars values={buckets.map((b) => avg(b.idx.map((i) => waterDays[i]!)))} color={t.water} goal={waterGoal} height={70} />
      </>
    ),
    steps: () => (
      <>
        {head("steps")}
        {big(fmt(stepAvg), tr("qadam/kun"), tr("maqsad {g}", { g: fmt(state.settings.stepGoal) }))}
        <Bars values={buckets.map((b) => avg(b.idx.map((i) => stepDays[i]!)))} color={t.ok} goal={state.settings.stepGoal} height={70} />
      </>
    ),
    streak: () => (
      <>
        {head("streak")}
        <Row style={{ gap: 18 }}>
          {big(String(logged.length), `/ ${days.length}`, tr("kun to'ldirilgan"))}
          {big(String(best), tr("kun"), tr("eng uzun ketma-ketlik"))}
        </Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {sums.slice(-91).map((s) => (
            <View key={s.day} style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: s.entries.length ? t.accent : t.card2 }} />
          ))}
        </View>
      </>
    ),
    bodyfat: () => (
      <>
        {head("bodyfat", bfChange !== null ? <Badge text={`${bfChange > 0 ? "+" : ""}${bfChange}%`} color={bfChange <= 0 ? t.ok : t.warn} bg={bfChange <= 0 ? t.okSoft : t.warnSoft} /> : undefined)}
        {big(mLast ? String(mLast.bodyFatPct) : "—", "%", mLast ? tr("bel {w} sm · {d}", { w: mLast.waistCm, d: md(mLast.day) }) : tr("O'lchov yo'q"))}
      </>
    ),
    top: () => (
      <>
        {head("top")}
        {top.length === 0 && <Text style={{ color: t.faint }}>{tr("Hali yozuv yo'q")}</Text>}
        {top.map((x, i) => (
          <Row key={x.name} style={{ gap: 10 }}>
            <Text style={{ color: t.faint, fontWeight: "800", width: 18 }}>{i + 1}</Text>
            <Text style={{ color: t.text, fontWeight: "700", flex: 1 }} numberOfLines={1}>
              {x.name}
            </Text>
            <Text style={{ color: t.muted, fontWeight: "700" }}>
              {x.c}× · {fmt(x.k)} {tr("kkal")}
            </Text>
          </Row>
        ))}
      </>
    ),
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }}>
        <Row style={{ gap: 10, paddingTop: 6 }}>
          <IconButton name="chevronL" label={tr("Orqaga")} onPress={onClose} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.6 }}>{tr("Statistika")}</Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>{title}</Text>
          </View>
          <IconButton name="sliders" label={tr("Kartalar")} onPress={() => setCardsOpen(true)} />
          <IconButton name="download" label={tr("PDF")} onPress={() => void pdf()} active={busy} />
        </Row>
        <Row style={{ gap: 8 }}>
          <PillTabs
            value={mode === "custom" ? ("7" as Mode) : mode}
            onChange={(m) => setMode(m)}
            options={[
              { id: "7", label: tr("7 kun") },
              { id: "30", label: tr("30 kun") },
              { id: "90", label: tr("90 kun") },
              { id: "week", label: tr("Haftalik") },
            ]}
          />
          <IconButton name="calendar" label={tr("Davrni tanlash")} active={mode === "custom"} onPress={() => (setDraft({ a: from, b: to }), setPickOpen(true))} size={56} />
        </Row>

        {STAT_CARDS.filter((c) => !hidden.includes(c)).map((c) => (
          <Card key={c} style={{ gap: 12 }}>
            {card[c]()}
          </Card>
        ))}
      </ScrollView>

      <Sheet visible={pickOpen} onClose={() => setPickOpen(false)} title={tr("Davrni tanlang")} subtitle={draft.b ? `${md(draft.a < draft.b ? draft.a : draft.b)} – ${md(draft.a < draft.b ? draft.b : draft.a)}` : tr("Ikkinchi kunni tanlang")}
        footer={<FooterButtons cancel={tr("Bekor qilish")} ok={tr("Qo'llash")} disabled={!draft.b} onCancel={() => setPickOpen(false)} onOk={() => {
          if (!draft.b) return;
          const [a, b] = draft.a < draft.b ? [draft.a, draft.b] : [draft.b, draft.a];
          setRange({ from: a, to: b });
          setMode("custom");
          setPickOpen(false);
        }} />}
      >
        <MonthCalendar start={draft.a} end={draft.b} maxDay={today} marked={new Set(state.entries.map((e) => e.day))} onPick={(d) => setDraft(draft.b ? { a: d } : { a: draft.a, b: d })} />
      </Sheet>

      <Sheet visible={cardsOpen} onClose={() => setCardsOpen(false)} title={tr("Nimani ko'rsatish")}>
        <View style={{ backgroundColor: t.card, borderRadius: 20, paddingHorizontal: 14 }}>
          {STAT_CARDS.map((c, i) => (
            <ToggleRow
              key={c}
              icon={CARD_INFO[c].icon}
              title={tr(CARD_INFO[c].title)}
              value={!hidden.includes(c)}
              last={i === STAT_CARDS.length - 1}
              onChange={(on) => dispatch({ type: "settings", patch: { hiddenStats: on ? hidden.filter((x) => x !== c) : [...hidden, c] } })}
            />
          ))}
        </View>
      </Sheet>
    </View>
  );
}
