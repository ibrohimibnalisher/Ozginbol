import { useState } from "react";
import { Pressable, ScrollView, Share, Text, View } from "react-native";
import { LANGS, translator } from "@ozginbol/core";
import { Sheet, ToggleRow } from "../components/kit";
import { Group, Icon, ListRow, Segmented, SectionLabel, UnitInput } from "../components/ui";
import { MEALS, targetsOf, toCsv, type MealType } from "../diary";
import { deleteAllPhotoFiles } from "../photos";
import { setDailyReminders } from "../reminders";
import { useDiary, useT } from "../store";
import { useTheme } from "../theme";

export default function Settings() {
  const t = useTheme();
  const { state, dispatch } = useDiary();
  const { tr, lang } = useT();
  const s = state.settings;
  const set = (patch: Partial<typeof s>) => dispatch({ type: "settings", patch });
  const [mealsOpen, setMealsOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [remMsg, setRemMsg] = useState<string | null>(null);
  const [water, setWater] = useState(String(s.waterGoalMl ?? targetsOf(state)?.waterMl ?? 2000));
  const [stepGoal, setStepGoal] = useState(String(s.stepGoal));

  const reminders = async (on: boolean) => {
    const ok = await setDailyReminders(on, tr);
    if (ok) set({ reminders: on });
    setRemMsg(ok ? null : tr("Telefon bildirishnomaga ruxsat bermadi (yoki bu brauzer versiyasi)."));
  };
  const toggleMeal = (id: MealType, on: boolean) => {
    const next = MEALS.map((m) => m.id).filter((m) => (m === id ? on : s.meals.includes(m)));
    if (next.length) set({ meals: next });
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: t.text, fontSize: 32, fontWeight: "800", letterSpacing: -1, paddingTop: 6 }}>{tr("Sozlamalar")}</Text>

      <SectionLabel style={{ marginTop: 6 }}>{tr("Kundalik")}</SectionLabel>
      <View style={{ backgroundColor: t.card, borderRadius: 20, paddingHorizontal: 14 }}>
        <ToggleRow icon="leaf" color={t.ok} title={tr("Kletchatka")} subtitle={tr("Kundalikda tola miqdorini ko'rsatish")} value={s.showFiber} onChange={(v) => set({ showFiber: v })} />
        <ToggleRow icon="flask" color={t.water} title={tr("Natriy")} subtitle={tr("Tuz: kuniga 2300 mg gacha")} value={s.showSodium} onChange={(v) => set({ showSodium: v })} />
        <ToggleRow icon="drops" color={t.water} title={tr("Halqadagi suv")} subtitle={tr("Suvni kaloriya halqasi ichida ko'rsatish")} value={s.waterInRing} onChange={(v) => set({ waterInRing: v })} last={!s.waterInRing} />
        {s.waterInRing && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
            <Text style={{ color: t.text, fontWeight: "700", flex: 1, paddingLeft: 52 }}>{tr("Kunlik maqsad")}</Text>
            <View style={{ width: 140 }}>
              <UnitInput
                value={water}
                onChangeText={(v) => {
                  setWater(v);
                  const n = parseInt(v, 10);
                  if (n >= 500 && n <= 6000) set({ waterGoalMl: n });
                }}
                unit="ml"
              />
            </View>
          </View>
        )}
      </View>
      <Group>
        <ListRow icon="utensils" title={tr("Ovqatlanishlar")} subtitle={tr("{n} ta ovqatlanish", { n: s.meals.length })} onPress={() => setMealsOpen(true)} right={<Icon name="chevronR" size={18} color={t.faint} />} last />
      </Group>

      <SectionLabel style={{ marginTop: 6 }}>{tr("Sinxronlash")}</SectionLabel>
      <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 14, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: t.okSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name="steps" size={20} color={t.ok} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 15.5, fontWeight: "700" }}>{tr("Telefon qadam hisoblagichi")}</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>{tr("Qadamlar telefon sensoridan o'zi olinadi, internet kerak emas")}</Text>
          </View>
          <Icon name="check" size={20} color={t.ok} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text style={{ color: t.text, fontWeight: "700", flex: 1, paddingLeft: 52 }}>{tr("Qadam maqsadi")}</Text>
          <View style={{ width: 140 }}>
            <UnitInput
              value={stepGoal}
              onChangeText={(v) => {
                setStepGoal(v);
                const n = parseInt(v, 10);
                if (n >= 1000 && n <= 50000) set({ stepGoal: n });
              }}
              unit={tr("qadam")}
            />
          </View>
        </View>
      </View>

      <SectionLabel style={{ marginTop: 6 }}>{tr("Ilova")}</SectionLabel>
      <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 14, gap: 14 }}>
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name="globe" size={18} color={t.muted} />
            <Text style={{ color: t.text, fontWeight: "700" }}>Til · Язык · Language</Text>
          </View>
          <Segmented
            value={lang}
            onChange={(v) => {
              set({ lang: v });
              if (s.reminders) void setDailyReminders(true, translator(v));
            }}
            options={LANGS.map((l) => ({ id: l.id, label: l.label }))}
          />
        </View>
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name="palette" size={18} color={t.muted} />
            <Text style={{ color: t.text, fontWeight: "700" }}>{tr("Mavzu")}</Text>
          </View>
          <Segmented
            value={s.theme}
            onChange={(v) => set({ theme: v })}
            options={[
              { id: "dark", label: tr("Tungi ko'k") },
              { id: "light", label: tr("Yorug'") },
              { id: "system", label: tr("Tizim") },
            ]}
          />
        </View>
      </View>
      <View style={{ backgroundColor: t.card, borderRadius: 20, paddingHorizontal: 14 }}>
        <ToggleRow icon="bell" title={tr("Eslatmalar")} subtitle={tr("Nonushta 8:30, tushlik 13:15, kechki 19:30, suv 11:00 va 16:00")} value={s.reminders} onChange={(v) => void reminders(v)} last />
      </View>
      {remMsg && <Text style={{ color: t.warn, fontSize: 13 }}>{remMsg}</Text>}
      <Group>
        <ListRow icon="share" title={tr("Kundalikni eksport qilish (CSV)")} subtitle={tr("Excel ochadi")} onPress={state.entries.length ? () => void Share.share({ title: tr("Ozginbol kundalik"), message: toCsv(state) }) : undefined} />
        <ListRow icon="info" title={tr("Maxfiylik")} subtitle={tr("Barcha ma'lumotlar faqat shu telefonda saqlanadi.")} last />
      </Group>
      <Pressable
        onPress={() => {
          if (!confirm) return setConfirm(true);
          void deleteAllPhotoFiles();
          dispatch({ type: "reset" });
        }}
        style={{ height: 52, borderRadius: 16, backgroundColor: t.warnSoft, alignItems: "center", justifyContent: "center", marginTop: 6 }}
      >
        <Text style={{ color: t.danger, fontWeight: "800" }}>{confirm ? tr("Rostdan ham hammasini o'chiraymi? Bosing") : tr("Ma'lumotlarni tozalash")}</Text>
      </Pressable>
      <Text style={{ color: t.faint, textAlign: "center", fontSize: 12 }}>BeHealthy 0.7.4</Text>

      <Sheet visible={mealsOpen} onClose={() => setMealsOpen(false)} title={tr("Ovqatlanishlar")} subtitle={tr("Kundalikda qaysilari ko'rinsin")}>
        <View style={{ backgroundColor: t.card, borderRadius: 20, paddingHorizontal: 14 }}>
          {MEALS.map((m, i) => (
            <ToggleRow key={m.id} icon={(["sun", "bowl", "moon", "apple"] as const)[i]!} title={tr(m.label)} value={s.meals.includes(m.id)} onChange={(v) => toggleMeal(m.id, v)} last={i === MEALS.length - 1} />
          ))}
        </View>
      </Sheet>
    </ScrollView>
  );
}
