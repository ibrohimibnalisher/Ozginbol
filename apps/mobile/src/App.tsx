import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Animated, BackHandler, Easing, Pressable, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { dayKey, type MealType } from "./diary";
import { DiaryProvider, useDiary, useT } from "./store";
import { ThemeModeContext, useTheme } from "./theme";
import { Gradient, Icon, type IconName } from "./components/ui";
import AddSheet from "./screens/AddSheet";
import Diary from "./screens/Diary";
import Menu from "./screens/Menu";
import MyFoods from "./screens/MyFoods";
import Photos from "./screens/Photos";
import Profile from "./screens/Profile";
import Settings from "./screens/Settings";
import Stats from "./screens/Stats";
import Training from "./screens/Training";
import Wizard, { type Tape } from "./screens/Wizard";

type Tab = "settings" | "diary" | "profile";
type Overlay = "stats" | "wizard" | "myFoods" | "training" | "photos" | "menu" | null;

const TABS: { id: Tab; icon: IconName; label: string }[] = [
  { id: "settings", icon: "settings", label: "Sozlamalar" },
  { id: "diary", icon: "book", label: "Kundalik" },
  { id: "profile", icon: "profile", label: "Profil" },
];

const TAB_ON = 124;
const TAB_OFF = 88;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function Shell() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { state, dispatch, ready } = useDiary();
  const { tr } = useT();
  const [tab, setTab] = useState<Tab>("diary");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [day, setDay] = useState(dayKey());
  const [adding, setAdding] = useState<MealType | null>(null);
  // iOS-style motion: the blue pill springs to the new tab, the page slides in from that side.
  const tabIndex = TABS.findIndex((x) => x.id === tab);
  const pos = useRef(new Animated.Value(tabIndex)).current;
  const slide = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const prevIndex = useRef(tabIndex);
  useEffect(() => {
    const dir = Math.sign(tabIndex - prevIndex.current);
    prevIndex.current = tabIndex;
    Animated.spring(pos, { toValue: tabIndex, useNativeDriver: false, damping: 18, stiffness: 190, mass: 0.9 }).start();
    if (!dir) return;
    slide.setValue(dir * 60);
    fade.setValue(0.4);
    Animated.parallel([
      Animated.spring(slide, { toValue: 0, useNativeDriver: true, damping: 22, stiffness: 220 }),
      Animated.timing(fade, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [tabIndex]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (overlay) return setOverlay(null), true;
      if (tab !== "diary") return setTab("diary"), true;
      return false;
    });
    return () => sub.remove();
  }, [overlay, tab]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.bg }}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  }
  const saveProfile = (p: NonNullable<typeof state.profile>, tape?: Tape) => {
    dispatch({ type: "setProfile", profile: p });
    if (tape && p.bodyFatPct !== undefined) dispatch({ type: "measure", m: { day: dayKey(), ...tape, weightKg: p.weightKg, bodyFatPct: p.bodyFatPct } });
    // Recalculated targets apply from today; days before keep their own.
    if (state.settings.plans.length) dispatch({ type: "plan", plan: { from: dayKey(), auto: true, calories: 0, protein: 0, fat: 0, carbs: 0 } });
  };
  if (!state.profile) return <Wizard onDone={saveProfile} />;

  const close = () => setOverlay(null);
  let body: ReactNode;
  if (overlay === "stats") body = <Stats onClose={close} />;
  else if (overlay === "myFoods") body = <MyFoods onClose={close} />;
  else if (overlay === "training") body = <Overlay onClose={close} title={tr("Mashqlar")}><Training /></Overlay>;
  else if (overlay === "photos") body = <Photos onClose={close} />;
  else if (overlay === "menu") body = <Menu day={day} onClose={close} />;
  else if (tab === "settings") body = <Settings />;
  else if (tab === "profile" || overlay === "wizard")
    body = (
      <Profile
        onWizard={() => setOverlay("wizard")}
        onStats={() => setOverlay("stats")}
        onMyFoods={() => setOverlay("myFoods")}
        onTraining={() => setOverlay("training")}
        onPhotos={() => setOverlay("photos")}
        onMenu={() => setOverlay("menu")}
      />
    );
  else body = <Diary day={day} setDay={setDay} onAdd={setAdding} onMenu={() => setOverlay("menu")} />;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Animated.View style={{ flex: 1, opacity: overlay && overlay !== "wizard" ? 1 : fade, transform: [{ translateX: overlay && overlay !== "wizard" ? 0 : slide }] }}>{body}</Animated.View>
      {(!overlay || overlay === "wizard") && (
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: Math.max(insets.bottom, 10) + 6, alignItems: "center" }}>
          <View
            style={{
              flexDirection: "row",
              backgroundColor: t.card,
              borderRadius: 32,
              padding: 6,
              gap: 4,
              borderWidth: 1,
              borderColor: t.border,
              shadowColor: "#000",
              shadowOpacity: 0.35,
              shadowRadius: 18,
              shadowOffset: { width: 0, height: 8 },
              elevation: 12,
            }}
          >
            <Animated.View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 6,
                height: 52,
                width: TAB_ON,
                borderRadius: 26,
                backgroundColor: t.accent,
                left: pos.interpolate({ inputRange: TABS.map((_, i) => i), outputRange: TABS.map((_, i) => 6 + i * (TAB_OFF + 4)) }),
              }}
            />
            {TABS.map((x, i) => {
              const on = tab === x.id;
              return (
                <AnimatedPressable
                  key={x.id}
                  onPress={() => setTab(x.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={tr(x.label)}
                  style={{
                    height: 52,
                    borderRadius: 26,
                    alignItems: "center",
                    justifyContent: "center",
                    width: pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [TAB_OFF, TAB_ON, TAB_OFF], extrapolate: "clamp" }),
                  }}
                >
                  <Icon name={x.icon} size={23} color={on ? "#fff" : t.muted} stroke={on ? 2.4 : 2} />
                </AnimatedPressable>
              );
            })}
          </View>
        </View>
      )}
      <AddSheet day={day} meal={adding} onClose={() => setAdding(null)} />
      {overlay === "wizard" && (
        <Wizard
          sheet
          initial={state.profile}
          onCancel={() => setOverlay(null)}
          onDone={(p, tape) => {
            saveProfile(p, tape);
            setOverlay(null);
          }}
        />
      )}
    </View>
  );
}

/** Full-screen page with a back button, for screens that have no header of their own. */
function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  const { tr } = useT();
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 10 }}>
        <Pressable onPress={onClose} accessibilityLabel={tr("Orqaga")} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }}>
          <Icon name="chevronL" size={22} color={t.text} />
        </Pressable>
        <Text style={{ color: t.text, fontSize: 22, fontWeight: "800" }}>{title}</Text>
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

function Themed() {
  const { state } = useDiary();
  return (
    <ThemeModeContext.Provider value={state.settings.theme ?? "dark"}>
      <Frame />
    </ThemeModeContext.Provider>
  );
}

function Frame() {
  const t = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={["top", "left", "right"]}>
      <StatusBar style={t.dark ? "light" : "dark"} />
      <Shell />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <DiaryProvider>
        <Themed />
      </DiaryProvider>
    </SafeAreaProvider>
  );
}
