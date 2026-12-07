import { useEffect, useRef, useState, type ReactNode } from "react";
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import { useT } from "../store";
import { useTheme } from "../theme";
import { Gradient, Icon, type IconName } from "./ui";

/** Bottom sheet: dimmed backdrop, rounded top, title row with a close button, scrolling body and an optional footer. */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  full,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Take almost the whole screen (search, forms). */
  full?: boolean;
}) {
  const t = useTheme();
  const { tr } = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: t.overlay }} onPress={onClose} accessibilityLabel={tr("Yopish")} />
        <View
          style={{
            backgroundColor: t.bg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            maxHeight: full ? "94%" : "88%",
            minHeight: full ? "94%" : undefined,
            paddingBottom: Math.max(insets.bottom, 12),
          }}
        >
          <View style={{ alignItems: "center", paddingTop: 10 }}>
            <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: t.card3 }} />
          </View>
          {title !== undefined && (
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6, gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.5 }}>{title}</Text>
                {subtitle ? <Text style={{ color: t.muted, fontSize: 13.5, marginTop: 2 }}>{subtitle}</Text> : null}
              </View>
              <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tr("Yopish")} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }}>
                <Icon name="close" size={20} color={t.muted} />
              </Pressable>
            </View>
          )}
          <ScrollView style={{ flexGrow: full ? 1 : 0 }} contentContainerStyle={{ padding: 20, paddingTop: 10, gap: 14 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer && <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingTop: 10 }}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Two buttons in a sheet footer: a quiet cancel and a gradient main action. */
export function FooterButtons({ cancel, ok, onCancel, onOk, disabled }: { cancel: string; ok: string; onCancel: () => void; onOk: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <>
      <Pressable onPress={onCancel} style={({ pressed }) => ({ flex: 1, height: 54, borderRadius: 16, backgroundColor: t.card2, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
        <Text style={{ color: t.text, fontWeight: "700", fontSize: 16 }}>{cancel}</Text>
      </Pressable>
      <Pressable
        onPress={onOk}
        disabled={disabled}
        style={({ pressed }) => ({ flex: 1.4, height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: disabled ? t.card3 : t.accent, opacity: pressed ? 0.8 : 1 })}
      >
        <Text style={{ color: disabled ? t.faint : "#fff", fontWeight: "800", fontSize: 16 }} numberOfLines={1}>
          {ok}
        </Text>
      </Pressable>
    </>
  );
}

const GAP = 10;
const round = (v: number, step: number) => Math.round(v / step) * step;
const fmt = (v: number, step: number) => (step < 1 ? v.toFixed(1) : String(Math.round(v)));

/**
 * Ruler picker: a big value with − and + on the sides, and a tape below
 * that scrolls under a fixed centre mark. One tick per step; a label every
 * `per` ticks. Virtualised, so 30-250 kg in 0.1 steps stays light.
 */
export function Ruler({
  value,
  onChange,
  min,
  max,
  step = 1,
  per = 10,
  unit,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  per?: number;
  unit: string;
}) {
  const t = useTheme();
  const list = useRef<FlatList<number>>(null);
  const [w, setW] = useState(0);
  const touching = useRef(false);
  const last = useRef(value);
  // Labels fall on round numbers: the tape starts at the multiple below min.
  const base = Math.floor(min / (step * per) + 1e-9) * step * per;
  const segs = Math.ceil((max - base) / (step * per)) + 1;
  const data = Array.from({ length: segs }, (_, i) => i);
  const offsetOf = (v: number) => Math.round((v - base) / step) * GAP;

  useEffect(() => {
    if (!w || touching.current) return;
    if (Math.abs(last.current - value) < step / 2 && last.current !== value) return;
    list.current?.scrollToOffset({ offset: offsetOf(value), animated: false });
    last.current = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, w]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!touching.current) return;
    const v = Math.min(max, Math.max(min, round(base + (e.nativeEvent.contentOffset.x / GAP) * step, step)));
    const r = Number(fmt(v, step));
    if (r !== last.current) {
      last.current = r;
      onChange(r);
    }
  };
  const bump = (d: number) => {
    const v = Math.min(max, Math.max(min, Number(fmt(round(value + d, step), step))));
    touching.current = false;
    onChange(v);
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable onPress={() => bump(-step)} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }} accessibilityLabel="−">
          <Icon name="minus" size={24} color={t.text} />
        </Pressable>
        <Text style={{ color: t.text, fontSize: 56, fontWeight: "800", letterSpacing: -2 }}>
          {fmt(value, step)}
          <Text style={{ fontSize: 20, color: t.muted, fontWeight: "700" }}> {unit}</Text>
        </Text>
        <Pressable onPress={() => bump(step)} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }} accessibilityLabel="+">
          <Icon name="plus" size={24} color={t.text} />
        </Pressable>
      </View>
      <View style={{ height: 78, backgroundColor: t.card, borderRadius: 20, overflow: "hidden" }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <FlatList
            ref={list}
            data={data}
            horizontal
            keyExtractor={(i) => String(i)}
            showsHorizontalScrollIndicator={false}
            snapToInterval={GAP}
            decelerationRate="fast"
            getItemLayout={(_, i) => ({ length: per * GAP, offset: w / 2 + i * per * GAP, index: i })}
            contentContainerStyle={{ paddingHorizontal: w / 2 }}
            initialNumToRender={Math.ceil(w / (per * GAP)) + 2}
            windowSize={7}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onScrollBeginDrag={() => (touching.current = true)}
            onMomentumScrollEnd={() => (touching.current = false)}
            onScrollEndDrag={(e) => {
              if (Math.abs(e.nativeEvent.velocity?.x ?? 0) < 0.05) touching.current = false;
            }}
            renderItem={({ item: seg }) => (
              <View style={{ width: per * GAP, height: 78 }}>
                {Array.from({ length: per }, (_, k) => {
                  const v = base + (seg * per + k) * step;
                  if (v > max + step / 2) return null;
                  const out = v < min - step / 2;
                  const major = k === 0;
                  const mid = per % 2 === 0 && k === per / 2;
                  return (
                    <View key={k} style={{ position: "absolute", left: k * GAP - 1, top: 10, width: 2, height: major ? 30 : mid ? 22 : 14, borderRadius: 1, backgroundColor: major ? t.muted : t.faint, opacity: out ? 0.25 : major ? 1 : 0.7 }} />
                  );
                })}
                {base + seg * per * step <= max && (
                  <Text style={{ position: "absolute", left: -20, width: 40, top: 46, textAlign: "center", color: t.muted, fontSize: 12, fontWeight: "700" }}>
                    {fmt(base + seg * per * step, 1)}
                  </Text>
                )}
              </View>
            )}
          />
        )}
        <View pointerEvents="none" style={{ position: "absolute", left: w / 2 - 2, top: 4, width: 4, height: 44, borderRadius: 2, backgroundColor: t.accent }} />
      </View>
    </View>
  );
}

/** A settings row with an icon tile, a title, an optional hint, and a switch. */
export function ToggleRow({ icon, color, title, subtitle, value, onChange, last }: { icon: IconName; color?: string; title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border }}>
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: t.card2, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={20} color={color ?? t.accentStrong} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 15.5, fontWeight: "700" }}>{title}</Text>
        {subtitle ? <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 2 }}>{subtitle}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: t.accent, false: t.card3 }} thumbColor="#fff" />
    </View>
  );
}

const WEEK = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentyabr", "Oktyabr", "Noyabr", "Dekabr"];
const key = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * Month grid. Tap one day (single) or two days (range). Days after `maxDay`
 * are disabled; days in `marked` get a dot (days with entries).
 */
export function MonthCalendar({
  start,
  end,
  onPick,
  maxDay,
  marked,
}: {
  start: string;
  end?: string;
  onPick: (day: string) => void;
  maxDay: string;
  marked?: Set<string>;
}) {
  const t = useTheme();
  const { tr } = useT();
  const [y0, m0] = (end ?? start).split("-").map(Number) as [number, number];
  const [ym, setYm] = useState({ y: y0, m: m0 - 1 });
  const first = new Date(ym.y, ym.m, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const move = (d: number) => setYm(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 }));
  const lo = end && end < start ? end : start;
  const hi = end && end < start ? start : end;

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable onPress={() => move(-1)} hitSlop={10} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }} accessibilityLabel={tr("Oldingi oy")}>
          <Icon name="chevronL" size={20} color={t.text} />
        </Pressable>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "800" }}>
          {tr(MONTHS[ym.m]!)} {ym.y}
        </Text>
        <Pressable onPress={() => move(1)} hitSlop={10} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }} accessibilityLabel={tr("Keyingi oy")}>
          <Icon name="chevronR" size={20} color={t.text} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row" }}>
        {WEEK.map((w) => (
          <Text key={w} style={{ flex: 1, textAlign: "center", color: t.faint, fontSize: 12, fontWeight: "700" }}>
            {tr(w)}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((d, i) => {
          if (d === null) return <View key={i} style={{ width: `${100 / 7}%`, height: 46 }} />;
          const k = key(ym.y, ym.m, d);
          const edge = k === lo || k === hi;
          const inside = hi ? k > lo && k < hi : false;
          const off = k > maxDay;
          return (
            <Pressable key={i} disabled={off} onPress={() => onPick(k)} style={{ width: `${100 / 7}%`, height: 46, alignItems: "center", justifyContent: "center" }}>
              {inside && <View style={{ position: "absolute", left: 0, right: 0, top: 5, bottom: 5, backgroundColor: t.accentSoft }} />}
              <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                {edge && <Gradient />}
                <Text style={{ color: edge ? "#fff" : off ? t.faint : t.text, fontWeight: edge ? "800" : "600", fontSize: 15, opacity: off ? 0.5 : 1 }}>{d}</Text>
              </View>
              {marked?.has(k) && !edge && <View style={{ position: "absolute", bottom: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: t.accent }} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Small rounded label: "TAVSIYA", "O'rtacha", "-1.2 kg". */
export function Badge({ text, color, bg }: { text: string; color: string; bg: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, alignSelf: "flex-start" }}>
      <Text style={{ color, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.3 }}>{text}</Text>
    </View>
  );
}

/** Line chart over points (null = no data that day); fills under the line. */
export function LineChart({ values, color, height = 120, target }: { values: (number | null)[]; color: string; height?: number; target?: number }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const pts = values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
  const all = [...pts.map((p) => p.v), ...(target !== undefined ? [target] : [])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo) * 0.15 || 1;
  const y = (v: number) => height - 8 - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * (height - 16);
  const x = (i: number) => (values.length > 1 ? (i / (values.length - 1)) * (w - 8) + 4 : w / 2);
  const line = pts.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const area = pts.length > 1 ? `${line} L${x(pts[pts.length - 1]!.i).toFixed(1)},${height} L${x(pts[0]!.i).toFixed(1)},${height} Z` : "";
  return (
    <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && pts.length > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            <SvgGradient id="lc" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.35} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </SvgGradient>
          </Defs>
          {target !== undefined && <Path d={`M0,${y(target)} L${w},${y(target)}`} stroke={t.faint} strokeDasharray="4 5" strokeWidth={1.5} />}
          {area ? <Path d={area} fill="url(#lc)" /> : null}
          <Path d={line} stroke={color} strokeWidth={2.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {pts.length > 0 && <Circle cx={x(pts[pts.length - 1]!.i)} cy={y(pts[pts.length - 1]!.v)} r={4.5} fill={color} />}
        </Svg>
      )}
    </View>
  );
}

/** Vertical bars, one per value; `goal` draws a dashed line. */
export function Bars({ values, color, height = 110, goal, labels }: { values: number[]; color: string; height?: number; goal?: number; labels?: string[] }) {
  const t = useTheme();
  const max = Math.max(1, goal ?? 0, ...values);
  const gy = goal ? height - (goal / max) * height : null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: values.length > 40 ? 1 : 4 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, height: Math.max(3, (v / max) * height), borderRadius: values.length > 40 ? 1 : 5, backgroundColor: goal && v >= goal ? color : color + (v ? "99" : "33") }} />
        ))}
        {gy !== null && <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: gy, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: t.faint }} />}
      </View>
      {labels && (
        <View style={{ flexDirection: "row", gap: 4 }}>
          {labels.map((l, i) => (
            <Text key={i} style={{ flex: 1, textAlign: "center", color: t.faint, fontSize: 10.5, fontWeight: "700" }}>
              {l}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
