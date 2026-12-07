import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import type { Activity, Goal, Profile, Sex } from "@ozginbol/core";
import { FAT_CATEGORY_LABELS, GOAL_INFO, LANGS, bodyComposition, computeTargets, measurementError } from "@ozginbol/core";
import { Ruler } from "../components/kit";
import { ChoiceCard, Chip, Gradient, Icon, Segmented, UnitInput, type IconName } from "../components/ui";
import { dayKey, shiftDay } from "../diary";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";

export interface Tape {
  neckCm: number;
  waistCm: number;
  hipCm?: number;
}

export const GOALS: { id: Goal; label: string; hint: string; icon: IconName }[] = [
  { id: "lose", label: "Vazn kamaytirish", hint: "Sarfdan kamroq yeyish, mushak saqlanadi", icon: "chart" },
  { id: "cut", label: "Sushka (quritish)", hint: "Yog'ni tez quritish, oqsil juda yuqori", icon: "flame" },
  { id: "maintain", label: "Vaznni saqlash", hint: "Vazn joyida qoladi", icon: "scale" },
  { id: "gain", label: "Massa yig'ish", hint: "Mushak uchun kichik ortiqcha kaloriya", icon: "dumbbell" },
  { id: "recomp", label: "Rekompozitsiya", hint: "Sarf darajasida yeyish, tana shaklini mashq bilan o'zgartirish", icon: "refresh" },
];

export const ACTIVITIES: { id: Activity; label: string; hint: string }[] = [
  { id: "sedentary", label: "Minimal", hint: "Ofis ishi, mashq yo'q" },
  { id: "light", label: "Kam", hint: "Haftada 1-3 yengil mashg'ulot" },
  { id: "moderate", label: "O'rtacha", hint: "Haftada 3-5 mashg'ulot" },
  { id: "active", label: "Yuqori", hint: "Har kuni mashg'ulot" },
  { id: "very_active", label: "Juda yuqori", hint: "Og'ir jismoniy ish + mashg'ulot" },
];

/** Activity that fits an average step count. */
export function activityForSteps(steps: number): Activity {
  if (steps < 5000) return "sedentary";
  if (steps < 7500) return "light";
  if (steps < 10000) return "moderate";
  if (steps < 12500) return "active";
  return "very_active";
}

/** Average daily steps over the last week with data. */
export function averageSteps(steps: Record<string, number>, today = dayKey()): number {
  const v: number[] = [];
  for (let i = 0; i < 7; i++) {
    const s = steps[shiftDay(today, -i)];
    if (s && s > 0) v.push(s);
  }
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Gradient scale from 2% to 40% body fat with a marker. */
export function FatScale({ pct, sex }: { pct: number; sex: Sex }) {
  const t = useTheme();
  const x = Math.min(1, Math.max(0, (pct - 2) / 38));
  const bounds = sex === "male" ? [6, 14, 18, 25] : [14, 21, 25, 32];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ height: 14, justifyContent: "center" }}>
        <Svg width="100%" height={10} style={{ position: "absolute", left: 0, right: 0 }}>
          <Defs>
            <LinearGradient id="fs" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#38bdf8" />
              <Stop offset="0.35" stopColor="#34d399" />
              <Stop offset="0.6" stopColor="#f5a524" />
              <Stop offset="1" stopColor="#f87171" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="10" rx="5" fill="url(#fs)" />
        </Svg>
        <View style={{ position: "absolute", left: `${x * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: "#fff", borderWidth: 4, borderColor: t.text }} />
      </View>
      <View style={{ height: 14 }}>
        {[2, ...bounds, 40].map((b, i, all) => (
          <Text
            key={b}
            style={{ position: "absolute", left: `${((b - 2) / 38) * 100}%`, width: 36, marginLeft: i === 0 ? 0 : i === all.length - 1 ? -36 : -18, textAlign: i === 0 ? "left" : i === all.length - 1 ? "right" : "center", color: t.faint, fontSize: 11, fontWeight: "700" }}
          >
            {b}%
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Inputs for waist, neck (and hip for women) with a live Navy estimate. */
export function TapeFields({ sex, heightCm, weightKg, age, waist, neck, hip, setWaist, setNeck, setHip }: { sex: Sex; heightCm: number; weightKg: number; age: number; waist: string; neck: string; hip: string; setWaist: (v: string) => void; setNeck: (v: string) => void; setHip: (v: string) => void }) {
  const t = useTheme();
  const { tr } = useT();
  const n = (s: string) => parseFloat(s.replace(",", "."));
  const tape = n(waist) > 0 && n(neck) > 0 && (sex === "male" || n(hip) > 0) ? { neckCm: n(neck), waistCm: n(waist), ...(sex === "female" ? { hipCm: n(hip) } : {}) } : null;
  const m = tape ? { sex, age, heightCm, weightKg, ...tape } : null;
  const err = m ? measurementError(m) : null;
  const comp = m && !err ? bodyComposition(m) : null;
  const field = (label: string, hint: string, v: string, set: (x: string) => void, ph: string) => (
    <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 14, gap: 8 }}>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: "800" }}>{label}</Text>
      <Text style={{ color: t.muted, fontSize: 13, lineHeight: 18 }}>{hint}</Text>
      <UnitInput value={v} onChangeText={set} unit={tr("sm")} placeholder={ph} accessibilityLabel={label} />
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      {field(tr("Bel aylanasi"), sex === "male" ? tr("Kindik ustidan, nafas chiqargandan keyin, qorinni tortmasdan.") : tr("Belning eng ingichka joyidan, nafas chiqargandan keyin."), waist, setWaist, sex === "male" ? "84" : "72")}
      {field(tr("Bo'yin aylanasi"), tr("Kekirdakdan pastroqdan, lentani biroz pastga qiyalab."), neck, setNeck, sex === "male" ? "38" : "32")}
      {sex === "female" && field(tr("Son (bo'ksa) aylanasi"), tr("Dumbaning eng keng joyidan."), hip, setHip, "98")}
      {err && <Text style={{ color: t.warn, fontWeight: "600" }}>{tr(err)}</Text>}
      {comp && (
        <View style={{ backgroundColor: t.accentSoft, borderRadius: 20, padding: 16, gap: 10 }}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: "800" }}>
            {tr("Tana yog'i")} ≈ {comp.bodyFatPct} % · <Text style={{ color: t.accentStrong }}>{cap(tr(FAT_CATEGORY_LABELS[comp.category]))}</Text>
          </Text>
          <FatScale pct={comp.bodyFatPct} sex={sex} />
        </View>
      )}
    </View>
  );
}

const TOTAL = 9;

/**
 * Nine short steps that set the daily targets: sex, age, height, weight,
 * tape measurements, goal, steps, activity, and a summary. Used on first
 * launch and from Profile to recalculate.
 */
export default function Wizard({ initial, onDone, onCancel, sheet }: { initial?: Profile | null; onDone: (p: Profile, tape?: Tape) => void; onCancel?: () => void; /** Open as a bottom popup over the current screen. */ sheet?: boolean }) {
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr, lang } = useT();
  const last = state.measurements[state.measurements.length - 1];
  const avg = averageSteps(state.steps);
  const [step, setStep] = useState(1);
  const [sex, setSex] = useState<Sex>(initial?.sex ?? "male");
  const [age, setAge] = useState(initial?.age ?? 28);
  const [height, setHeight] = useState(initial?.heightCm ?? 172);
  const [weight, setWeight] = useState(initial?.weightKg ?? 75);
  const [waist, setWaist] = useState(last ? String(last.waistCm) : "");
  const [neck, setNeck] = useState(last ? String(last.neckCm) : "");
  const [hip, setHip] = useState(last?.hipCm ? String(last.hipCm) : "");
  const [goal, setGoal] = useState<Goal>(initial?.goal ?? "lose");
  const [rate, setRate] = useState(initial?.rateKgPerWeek ?? GOAL_INFO[initial?.goal ?? "lose"].defaultRate);
  const [steps, setSteps] = useState(avg || 6000);
  const [activity, setActivity] = useState<Activity>(initial?.activity ?? activityForSteps(avg || 6000));

  const n = (s: string) => parseFloat(s.replace(",", "."));
  const tape: Tape | undefined = n(waist) > 0 && n(neck) > 0 && (sex === "male" || n(hip) > 0) ? { neckCm: n(neck), waistCm: n(waist), ...(sex === "female" ? { hipCm: n(hip) } : {}) } : undefined;
  const comp = useMemo(() => {
    if (!tape) return null;
    const m = { sex, age, heightCm: height, weightKg: weight, ...tape };
    return measurementError(m) ? null : bodyComposition(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sex, age, height, weight, waist, neck, hip]);
  const fixedRate = goal === "maintain" || goal === "recomp";
  const profile: Profile = {
    sex,
    age,
    heightCm: height,
    weightKg: weight,
    activity,
    goal,
    ...(fixedRate ? {} : { rateKgPerWeek: rate }),
    ...(initial?.targetWeightKg && !fixedRate ? { targetWeightKg: initial.targetWeightKg } : {}),
    ...(comp ? { bodyFatPct: comp.bodyFatPct } : initial?.bodyFatPct ? { bodyFatPct: initial.bodyFatPct } : {}),
  };
  const targets = computeTargets(profile);
  const recommended = activityForSteps(steps);

  const next = () => (step < TOTAL ? setStep(step + 1) : onDone(profile, comp ? tape : undefined));
  const back = () => (step > 1 ? setStep(step - 1) : onCancel?.());

  const title = (s: string, sub?: string) => (
    <View style={{ gap: 6, marginBottom: 8 }}>
      <Text style={{ color: t.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.8 }}>{s}</Text>
      {sub ? <Text style={{ color: t.muted, fontSize: 15, lineHeight: 21 }}>{sub}</Text> : null}
    </View>
  );

  const tile = (label: string, value: string) => (
    <View key={label} style={{ width: "31%", flexGrow: 1, backgroundColor: t.card, borderRadius: 16, padding: 12, gap: 4 }}>
      <Text style={{ color: t.faint, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: t.text, fontSize: 14.5, fontWeight: "800" }}>
        {value}
      </Text>
    </View>
  );

  const content = (
    <>
      {sheet && (
        <View style={{ alignItems: "center", paddingTop: 10 }}>
          <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: t.card3 }} />
        </View>
      )}
      <View style={{ paddingHorizontal: 20, paddingTop: 14, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ color: t.muted, fontWeight: "800" }}>
            {step}/{TOTAL}
          </Text>
          {onCancel && (
            <Pressable onPress={onCancel} hitSlop={10} accessibilityLabel={tr("Yopish")} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }}>
              <Icon name="close" size={18} color={t.muted} />
            </Pressable>
          )}
        </View>
        <View style={{ flexDirection: "row", gap: 5 }}>
          {Array.from({ length: TOTAL }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: t.card2 }}>
              {i < step && <Gradient />}
            </View>
          ))}
        </View>
      </View>

      <ScrollView style={sheet ? { flexGrow: 0 } : { flex: 1 }} contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        {step === 1 && (
          <>
            {!initial && (
              <Segmented value={lang} onChange={(v) => dispatch({ type: "settings", patch: { lang: v } })} options={LANGS.map((l) => ({ id: l.id, label: l.label }))} />
            )}
            {title(tr("Jinsingiz"), tr("Kaloriya va tana yog'i formulasi jinsga qarab farq qiladi."))}
            <View style={{ flexDirection: "row", gap: 12 }}>
              <ChoiceCard title={tr("Erkak")} icon="male" active={sex === "male"} onPress={() => setSex("male")} />
              <ChoiceCard title={tr("Ayol")} icon="female" active={sex === "female"} onPress={() => setSex("female")} />
            </View>
          </>
        )}
        {step === 2 && (
          <>
            {title(tr("Yoshingiz"), tr("Yosh bilan tinch holatdagi sarf kamayadi."))}
            <Ruler value={age} onChange={setAge} min={14} max={90} step={1} per={5} unit={tr("yosh")} />
          </>
        )}
        {step === 3 && (
          <>
            {title(tr("Bo'yingiz"))}
            <Ruler value={height} onChange={setHeight} min={120} max={220} step={1} per={10} unit={tr("sm")} />
          </>
        )}
        {step === 4 && (
          <>
            {title(tr("Bugungi vazn"), tr("Ertalab, nonushtadan oldin tortilgani eng aniq."))}
            <Ruler value={weight} onChange={setWeight} min={30} max={250} step={0.1} per={10} unit={tr("kg")} />
          </>
        )}
        {step === 5 && (
          <>
            {title(tr("Tana o'lchamlari"), tr("Santimetr lenta bilan. Yog' foizini bilsak, me'yor aniqroq chiqadi. Hozir o'lchay olmasangiz, o'tkazib yuboring."))}
            <TapeFields sex={sex} heightCm={height} weightKg={weight} age={age} waist={waist} neck={neck} hip={hip} setWaist={setWaist} setNeck={setNeck} setHip={setHip} />
          </>
        )}
        {step === 6 && (
          <>
            {title(tr("Maqsadingiz"))}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {GOALS.map((g) => (
              <View key={g.id} style={{ width: "48%", flexGrow: 1, flexDirection: "row" }}>
                <ChoiceCard
                  title={tr(g.label)}
                  subtitle={tr(g.hint)}
                  active={goal === g.id}
                  onPress={() => {
                    setGoal(g.id);
                    setRate(GOAL_INFO[g.id].defaultRate);
                  }}
                />
              </View>
            ))}
            </View>
            {!fixedRate && (
              <View style={{ gap: 8 }}>
                <Text style={{ color: t.muted, fontWeight: "700" }}>{tr("Haftasiga")}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                  {GOAL_INFO[goal].rates.map((r) => (
                    <Chip key={r} label={`${r} ${tr("kg")}`} active={rate === r} onPress={() => setRate(r)} />
                  ))}
                </View>
              </View>
            )}
          </>
        )}
        {step === 7 && (
          <>
            {title(tr("Kunlik qadamlar"), tr("Telefon qadam hisoblagichi o'rtachani o'zi oladi. Bo'lmasa taxminan belgilang."))}
            <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: t.okSoft, alignItems: "center", justifyContent: "center" }}>
                <Icon name="steps" size={22} color={t.ok} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: "800" }}>{tr("Telefon qadam hisoblagichi")}</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>{avg ? tr("Oxirgi hafta o'rtachasi: {n} qadam", { n: avg.toLocaleString("ru-RU") }) : tr("Hali ma'lumot yo'q: telefon qadamlarni sanashni boshlaydi")}</Text>
              </View>
            </View>
            <Text style={{ color: t.faint, fontSize: 12, fontWeight: "800", letterSpacing: 1.2, textAlign: "center", marginTop: 8 }}>{tr("KUNIGA O'RTACHA")}</Text>
            <Ruler value={steps} onChange={setSteps} min={0} max={30000} step={100} per={10} unit={tr("qadam")} />
          </>
        )}
        {step === 8 && (
          <>
            {title(tr("Faolligingiz"), tr("Qadamlaringizga qarab tavsiya qildik, mashg'ulotlarni ham hisobga oling."))}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {ACTIVITIES.map((a) => (
              <View key={a.id} style={{ width: "48%", flexGrow: 1, flexDirection: "row" }}>
                <ChoiceCard title={tr(a.label)} subtitle={tr(a.hint)} active={activity === a.id} badge={a.id === recommended ? tr("TAVSIYA") : undefined} onPress={() => setActivity(a.id)} />
              </View>
            ))}
            </View>
          </>
        )}
        {step === 9 && (
          <>
            {title(tr("Hammasi shu"), tr("Tekshiring va saqlang. Keyin Profildan istalgan vaqtda o'zgartirasiz."))}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {tile(tr("Jins"), tr(sex === "male" ? "Erkak" : "Ayol"))}
              {tile(tr("Yosh"), String(age))}
              {tile(tr("Bo'y"), `${height} ${tr("sm")}`)}
              {tile(tr("Vazn"), `${weight.toFixed(1)} ${tr("kg")}`)}
              {tile(tr("Bel"), tape ? `${tape.waistCm} ${tr("sm")}` : "—")}
              {tile(tr("Bo'yin"), tape ? `${tape.neckCm} ${tr("sm")}` : "—")}
              {tile(tr("Maqsad"), tr(GOALS.find((g) => g.id === goal)!.label))}
              {tile(tr("Qadamlar"), steps.toLocaleString("ru-RU"))}
              {tile(tr("Faollik"), tr(ACTIVITIES.find((a) => a.id === activity)!.label))}
            </View>
            {comp && (
              <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 16, gap: 10 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: "800" }}>
                  {tr("Tana yog'i")} {comp.bodyFatPct}% · <Text style={{ color: t.accentStrong }}>{cap(tr(FAT_CATEGORY_LABELS[comp.category]))}</Text>
                </Text>
                <FatScale pct={comp.bodyFatPct} sex={sex} />
              </View>
            )}
            <View style={{ borderRadius: 24, padding: 20, overflow: "hidden", gap: 6 }}>
              <Gradient from={t.accent} to={t.carbs} />
              <Text style={{ color: "#ffffffcc", fontSize: 12, fontWeight: "800", letterSpacing: 1.4 }}>{tr("BIZ TAVSIYA QILAMIZ")}</Text>
              <Text style={{ color: "#fff", fontSize: 40, fontWeight: "800", letterSpacing: -1 }}>
                {targets.calories.toLocaleString("ru-RU")} <Text style={{ fontSize: 16 }}>{tr("kkal/kun")}</Text>
              </Text>
              <Text style={{ color: "#fff", fontSize: 15, fontWeight: "700" }}>
                {tr("O")} {targets.protein} g · {tr("Y")} {targets.fat} g · {tr("U")} {targets.carbs} g
              </Text>
              {targets.warnings.slice(0, 1).map((w) => (
                <Text key={w} style={{ color: "#ffffffd9", fontSize: 13, marginTop: 4 }}>
                  {tr(w)}
                </Text>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: sheet ? Math.max(insets.bottom, 12) : 16 }}>
        {(step > 1 || onCancel) && (
          <Pressable onPress={back} style={({ pressed }) => ({ flex: 1, height: 54, borderRadius: 16, backgroundColor: t.card2, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
            <Icon name="chevronL" size={18} color={t.text} />
            <Text style={{ color: t.text, fontWeight: "700", fontSize: 16 }}>{step > 1 ? tr("Orqaga") : tr("Bekor qilish")}</Text>
          </Pressable>
        )}
        <Pressable onPress={next} style={({ pressed }) => ({ flex: 1.6, height: 54, borderRadius: 16, backgroundColor: t.accent, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>{step === TOTAL ? tr("Saqlash") : step === 5 && !comp ? tr("O'tkazib yuborish") : tr("Davom etish")}</Text>
          {step < TOTAL && <Icon name="chevronR" size={18} color="#fff" />}
        </Pressable>
      </View>
    </>
  );

  if (!sheet) return <View style={{ flex: 1, backgroundColor: t.bg }}>{content}</View>;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => onCancel?.()} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable style={{ ...StyleSheet.absoluteFillObject, backgroundColor: t.overlay }} onPress={onCancel} accessibilityLabel={tr("Yopish")} />
        <View style={{ backgroundColor: t.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: "92%" }}>{content}</View>
      </View>
    </Modal>
  );
}
