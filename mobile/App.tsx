import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  StyleProp,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  AuthenticationError,
  clearSavedTokens,
  getCurrentUser,
  getMyStudentPortal,
  getMyTimetable,
  getStudentDashboard,
  isStudent,
  markAllNotificationsRead,
  markNotificationRead,
  readSavedTokens,
  signIn,
  signOut,
  verifyMfa,
} from "./src/api";
import type {
  AuthUser,
  StudentDashboardData,
  StudentPortalData,
  StudentTimetableEntry,
} from "./src/types";

type TabKey = "home" | "timetable" | "learning" | "fees" | "more";
type MorePage = "menu" | "notifications" | "exams" | "documents" | "profile";

const C = {
  canvas: "#F5F4EF",
  surface: "#FFFFFF",
  ink: "#17251E",
  muted: "#758078",
  green: "#285B45",
  greenDark: "#1D4735",
  greenSoft: "#E7F0E8",
  border: "#E5E9E3",
  amber: "#A86B22",
  amberSoft: "#F8F0E1",
  red: "#A8493D",
  redSoft: "#F8EAE7",
  slate: "#EFF1ED",
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function money(value: number): string {
  return "₹" + Math.max(0, Number(value || 0)).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function dateLabel(value: string | null | undefined): string {
  if (!value) return "Not specified";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StudentApp />
    </SafeAreaProvider>
  );
}

function StudentApp() {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const horizontalPadding = Math.max(12, Math.min(20, Math.round(windowWidth * 0.05)));

  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [authMessage, setAuthMessage] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState("");
  const [tab, setTab] = useState<TabKey>("home");
  const [morePage, setMorePage] = useState<MorePage>("menu");
  const [dashboard, setDashboard] = useState<StudentDashboardData | null>(null);
  const [portal, setPortal] = useState<StudentPortalData | null>(null);
  const [timetable, setTimetable] = useState<StudentTimetableEntry[]>([]);
  const [workspaceError, setWorkspaceError] = useState("");
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "android") return;

    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!user) {
        if (mfaChallenge) {
          setMfaChallenge("");
          setAuthMessage("");
          return true;
        }
        return false;
      }

      if (tab === "more" && morePage !== "menu") {
        setMorePage("menu");
        return true;
      }

      if (tab !== "home") {
        setTab("home");
        setMorePage("menu");
        return true;
      }

      Alert.alert(
        "Exit ACADLYX?",
        "Do you want to close your student workspace?",
        [
          { text: "Stay", style: "cancel" },
          { text: "Exit", style: "destructive", onPress: () => BackHandler.exitApp() },
        ],
      );
      return true;
    });

    return () => subscription.remove();
  }, [user, tab, morePage, mfaChallenge]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const tokens = await readSavedTokens();
        if (!tokens?.accessToken) return;
        const current = await getCurrentUser();
        if (!isStudent(current)) {
          await clearSavedTokens();
          if (mounted) setAuthMessage("This app is for student accounts only. Please use the ACADLYX web app for other roles.");
          return;
        }
        if (mounted) setUser(current);
      } catch {
        await clearSavedTokens();
        if (mounted) setAuthMessage("Your session could not be restored. Please sign in again.");
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoadingWorkspace(true);
    setWorkspaceError("");
    const [dashboardResult, portalResult] = await Promise.allSettled([
      getStudentDashboard(),
      getMyStudentPortal(),
    ]);
    const nextDashboard = dashboardResult.status === "fulfilled" ? dashboardResult.value : null;
    const nextPortal = portalResult.status === "fulfilled" ? portalResult.value : null;
    setDashboard(nextDashboard);
    setPortal(nextPortal);
    if (!nextDashboard && !nextPortal) {
      const reason = dashboardResult.status === "rejected"
        ? dashboardResult.reason
        : portalResult.status === "rejected" ? portalResult.reason : null;
      if (reason instanceof AuthenticationError) {
        await clearSavedTokens();
        setUser(null);
        setAuthMessage("Your session has expired. Please sign in again.");
      }
      setWorkspaceError(reason instanceof Error ? reason.message : "Your student workspace could not be loaded.");
    }
    setLoadingWorkspace(false);
  }, []);

  useEffect(() => {
    if (user) void loadWorkspace();
  }, [user, loadWorkspace]);

  const loadTimetable = useCallback(async () => {
    try {
      const entries = await getMyTimetable();
      setTimetable(entries);
    } catch (error) {
      setWorkspaceError(error instanceof Error ? error.message : "Timetable could not be loaded.");
    }
  }, []);

  useEffect(() => {
    if (user && tab === "timetable" && timetable.length === 0) void loadTimetable();
  }, [user, tab, timetable.length, loadTimetable]);

  async function handleLogin(identifier: string, password: string) {
    setAuthMessage("");
    try {
      const result = await signIn(identifier.trim(), password);
      if (result.mfaRequired) {
        setMfaChallenge(result.challengeToken || "");
        return;
      }
      if (!result.user || !isStudent(result.user)) {
        await clearSavedTokens();
        setAuthMessage("This app is for student accounts only. Other roles must continue using the ACADLYX web app.");
        return;
      }
      setUser(result.user);
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Unable to sign in. Please try again.");
    }
  }

  async function handleMfa(code: string) {
    if (!mfaChallenge) return;
    setAuthMessage("");
    try {
      const current = await verifyMfa(mfaChallenge, code.trim());
      setMfaChallenge("");
      if (!isStudent(current)) {
        await clearSavedTokens();
        setAuthMessage("This app is for student accounts only. Other roles must continue using the ACADLYX web app.");
        return;
      }
      setUser(current);
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Verification failed. Check the code and try again.");
    }
  }

  async function handleLogout() {
    try {
      await signOut();
    } catch {
      await clearSavedTokens();
    }
    setUser(null);
    setDashboard(null);
    setPortal(null);
    setTimetable([]);
    setTab("home");
    setMorePage("menu");
  }

  async function refreshAll() {
    setRefreshing(true);
    await loadWorkspace();
    if (tab === "timetable") await loadTimetable();
    setRefreshing(false);
  }

  async function handleTab(next: TabKey) {
    setTab(next);
    if (next !== "more") setMorePage("menu");
    if (next === "timetable" && timetable.length === 0) await loadTimetable();
  }

  if (booting) return <LoadingScreen label="Opening your student workspace" />;

  if (!user) {
    return (
      <LoginScreen
        message={authMessage}
        mfaChallenge={mfaChallenge}
        onLogin={handleLogin}
        onVerifyMfa={handleMfa}
        onCancelMfa={() => { setMfaChallenge(""); setAuthMessage(""); }}
      />
    );
  }

  const unreadCount = portal?.notifications?.unread ?? 0;
  const currentName = dashboard?.student?.firstName || portal?.student?.firstName || user.firstName;
  const screenContent = tab === "home"
    ? <HomeScreen user={user} dashboard={dashboard} portal={portal} error={workspaceError} loading={loadingWorkspace} retry={loadWorkspace} onOpenNotifications={() => { setTab("more"); setMorePage("notifications"); }} />
    : tab === "timetable"
      ? <TimetableScreen entries={timetable} loading={loadingWorkspace && timetable.length === 0} error={workspaceError} retry={loadTimetable} />
      : tab === "learning"
        ? <LearningScreen dashboard={dashboard} portal={portal} />
        : tab === "fees"
          ? <FeesScreen portal={portal} />
          : <MoreScreen
              page={morePage}
              user={user}
              portal={portal}
              onOpen={setMorePage}
              onLogout={handleLogout}
              onMarkRead={async (id) => {
                await markNotificationRead(id);
                await loadWorkspace();
              }}
              onMarkAllRead={async () => {
                await markAllNotificationsRead();
                await loadWorkspace();
              }}
            />;

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.appFrame, { width: "100%", maxWidth: 760, alignSelf: "center" }]}>
        <View style={[styles.topBar, { paddingHorizontal: horizontalPadding }]}>
          <View style={styles.brandMark}><Text style={styles.brandLetter}>A</Text></View>
          <View style={styles.brandCopy}>
            <Text style={styles.brandName}>ACADLYX</Text>
            <Text style={styles.brandCaption}>STUDENT</Text>
          </View>
          <Pressable style={styles.avatarButton} onPress={() => { setTab("more"); setMorePage("profile"); }}>
            <Text style={styles.avatarText}>{(currentName || "S").slice(0, 1).toUpperCase()}</Text>
          </Pressable>
        </View>

        <ScrollView
          key={tab + "-" + morePage}
          style={styles.contentScroll}
          contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding, paddingBottom: 28 + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={C.green} colors={[C.green]} />}
          keyboardShouldPersistTaps="handled"
        >
          {screenContent}
        </ScrollView>

        <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 6), minHeight: 67 + Math.max(insets.bottom, 6) }]}>
          <TabButton active={tab === "home"} label="Home" glyph="⌂" onPress={() => void handleTab("home")} />
          <TabButton active={tab === "timetable"} label="Classes" glyph="▦" onPress={() => void handleTab("timetable")} />
          <TabButton active={tab === "learning"} label="Learning" glyph="▤" onPress={() => void handleTab("learning")} />
          <TabButton active={tab === "fees"} label="Fees" glyph="₹" onPress={() => void handleTab("fees")} />
          <TabButton active={tab === "more"} label="More" glyph="···" count={unreadCount} onPress={() => void handleTab("more")} />
        </View>
      </View>
    </SafeAreaView>
  );
}

function LoadingScreen({ label }: { label: string }) {
  return (
    <SafeAreaView edges={["top", "right", "bottom", "left"]} style={styles.loadingScreen}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.loadingBrand}><Text style={styles.loadingBrandLetter}>A</Text></View>
      <Text style={styles.loadingTitle}>ACADLYX</Text>
      <ActivityIndicator color={C.green} style={{ marginTop: 22 }} />
      <Text style={styles.loadingLabel}>{label}</Text>
    </SafeAreaView>
  );
}

function LoginScreen({
  message,
  mfaChallenge,
  onLogin,
  onVerifyMfa,
  onCancelMfa,
}: {
  message: string;
  mfaChallenge: string;
  onLogin: (identifier: string, password: string) => Promise<void>;
  onVerifyMfa: (code: string) => Promise<void>;
  onCancelMfa: () => void;
}) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const { width: windowWidth } = useWindowDimensions();
  const compact = windowWidth < 360;

  async function submit() {
    if (!identifier.trim() || !password) return;
    setBusy(true);
    await onLogin(identifier, password);
    setBusy(false);
  }

  async function verify() {
    if (code.trim().length < 6) return;
    setBusy(true);
    await onVerifyMfa(code);
    setBusy(false);
  }

  return (
    <SafeAreaView edges={["top", "right", "bottom", "left"]} style={styles.loginSafe}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.loginContent,
            {
              paddingHorizontal: compact ? 16 : Math.min(28, Math.round(windowWidth * 0.07)),
              paddingVertical: compact ? 18 : 28,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
        <View style={styles.loginBrandRow}>
          <View style={styles.brandMarkLarge}><Text style={styles.brandLetterLarge}>A</Text></View>
          <View>
            <Text style={styles.brandNameLarge}>ACADLYX</Text>
            <Text style={styles.brandCaptionLarge}>STUDENT APPLICATION</Text>
          </View>
        </View>
        <View style={styles.loginIntro}>
          <Text style={styles.loginEyebrow}>YOUR CAMPUS, IN YOUR POCKET</Text>
          <Text style={styles.loginTitle}>{mfaChallenge ? "Verify your sign-in" : "Welcome back"}</Text>
          <Text style={styles.loginSubtitle}>{mfaChallenge ? "Enter the verification code from your authenticator." : "Sign in with your existing ACADLYX student account."}</Text>
        </View>
        <View style={styles.loginCard}>
          {mfaChallenge ? (
            <>
              <FieldLabel label="Verification code" />
              <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" placeholder="6-digit code" placeholderTextColor={C.muted} maxLength={8} />
              <PrimaryButton title="Verify and continue" busy={busy} onPress={verify} />
              <Pressable style={styles.cancelMfa} onPress={onCancelMfa}><Text style={styles.cancelMfaText}>Back to sign in</Text></Pressable>
            </>
          ) : (
            <>
              <FieldLabel label="Email or student ID" />
              <TextInput style={styles.input} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" placeholder="Enter your email or ID" placeholderTextColor={C.muted} />
              <FieldLabel label="Password" />
              <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry textContentType="password" placeholder="Enter your password" placeholderTextColor={C.muted} onSubmitEditing={() => void submit()} />
              <PrimaryButton title="Sign in to ACADLYX" busy={busy} onPress={submit} />
            </>
          )}
          {message ? <Text style={styles.errorText}>{message}</Text> : null}
        </View>
        <Text style={styles.loginFoot}>Student access only. Faculty, parents, staff and administrators continue using the existing web application.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function HomeScreen({
  user,
  dashboard,
  portal,
  error,
  loading,
  retry,
  onOpenNotifications,
}: {
  user: AuthUser;
  dashboard: StudentDashboardData | null;
  portal: StudentPortalData | null;
  error: string;
  loading: boolean;
  retry: () => Promise<void>;
  onOpenNotifications: () => void;
}) {
  const name = dashboard?.student?.firstName || portal?.student?.firstName || user.firstName;
  const attendance = portal?.attendance?.percentage ?? dashboard?.attendancePercentage ?? 0;
  const pendingAssignments = portal?.assignments?.filter((item) => !item.submission && !item.overdue).length
    ?? dashboard?.assignments?.filter((item) => item.status !== "submitted" && item.status !== "overdue").length
    ?? 0;
  const outstandingFees = portal?.fees?.reduce((sum, fee) => sum + Number(fee.balance || 0), 0) ?? 0;
  const classes = dashboard?.todaysClasses || [];

  return (
    <View>
      <View style={styles.homeIntroRow}>
        <View style={styles.homeIntroCopy}>
          <Text style={styles.eyebrow}>{greeting().toUpperCase()}</Text>
          <Text style={styles.homeTitle}>{name}</Text>
          <Text style={styles.homeSubtitle}>
            {portal?.enrollment?.program?.name || "Your student workspace"}
            {portal?.enrollment?.section?.semester?.name ? " · " + portal.enrollment.section.semester.name : ""}
          </Text>
        </View>
        <Pressable style={styles.notificationButton} onPress={onOpenNotifications}>
          <Text style={styles.notificationGlyph}>○</Text>
          {(portal?.notifications?.unread || 0) > 0 ? <View style={styles.notificationDot} /> : null}
        </Pressable>
      </View>

      {error && !dashboard && !portal ? (
        <Card style={styles.errorCard}>
          <Text style={styles.cardTitle}>Workspace unavailable</Text>
          <Text style={styles.bodyText}>{error}</Text>
          <PrimaryButton title="Try again" busy={loading} onPress={() => void retry()} />
        </Card>
      ) : (
        <>
          <View style={styles.metricsGrid}>
            <MetricCard label="Attendance" value={Math.round(attendance) + "%"} detail="Overall presence" tone="green" />
            <MetricCard label="Assignments" value={String(pendingAssignments)} detail="Pending work" tone="amber" />
            <MetricCard label="Today’s classes" value={String(classes.length)} detail="On your timetable" tone="neutral" />
            <MetricCard label="Fees due" value={money(outstandingFees)} detail="Outstanding balance" tone="neutral" />
          </View>

          <Card style={styles.attendanceCard}>
            <View style={styles.cardHeadingRow}>
              <View>
                <Text style={styles.cardEyebrow}>ATTENDANCE OVERVIEW</Text>
                <Text style={styles.cardTitle}>Keep your momentum</Text>
              </View>
              <Text style={styles.attendancePercent}>{Math.round(attendance)}%</Text>
            </View>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: Math.max(0, Math.min(100, attendance)) + "%" }]} /></View>
            <Text style={styles.smallMuted}>
              {portal?.attendance ? portal.attendance.present + " present out of " + portal.attendance.total + " recorded classes" : "Attendance synced from your institution"}
            </Text>
          </Card>

          <SectionHeading title="Today’s classes" actionLabel="See timetable" />
          <Card>
            {classes.length ? classes.slice(0, 4).map((item, index) => (
              <ClassRow key={item.courseCode + "-" + index} time={item.time} code={item.courseCode} title={item.courseName} meta={item.location} last={index === Math.min(classes.length, 4) - 1} />
            )) : <EmptyText text="No classes are scheduled for today." />}
          </Card>

          <SectionHeading title="Upcoming work" actionLabel="View learning" />
          <Card>
            {dashboard?.assignments?.length ? dashboard.assignments.slice(0, 3).map((item, index) => (
              <View key={item.id} style={[styles.listRow, index === Math.min(dashboard.assignments.length, 3) - 1 && styles.listRowLast]}>
                <View style={styles.listMark}><Text style={styles.listMarkText}>A</Text></View>
                <View style={styles.listMain}>
                  <Text style={styles.listTitle}>{item.title}</Text>
                  <Text style={styles.listMeta}>{item.courseCode} · {item.dueLabel}</Text>
                </View>
                <StatusPill label={item.status} />
              </View>
            )) : <EmptyText text="You are all caught up. New assignments will appear here." />}
          </Card>

          {dashboard?.announcements?.length ? (
            <>
              <SectionHeading title="Campus updates" />
              <Card>
                {dashboard.announcements.slice(0, 3).map((item, index) => (
                  <View key={item.id} style={[styles.listRow, index === Math.min(dashboard.announcements.length, 3) - 1 && styles.listRowLast]}>
                    <View style={styles.listMark}><Text style={styles.listMarkText}>N</Text></View>
                    <View style={styles.listMain}>
                      <Text style={styles.listTitle}>{item.title}</Text>
                      <Text style={styles.listMeta}>{item.postedLabel}</Text>
                    </View>
                  </View>
                ))}
              </Card>
            </>
          ) : null}
        </>
      )}
    </View>
  );
}

function TimetableScreen({
  entries,
  loading,
  error,
  retry,
}: {
  entries: StudentTimetableEntry[];
  loading: boolean;
  error: string;
  retry: () => Promise<void>;
}) {
  const today = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState(today);
  const daysWithClasses = useMemo(() => new Set(entries.map((entry) => entry.dayOfWeek)), [entries]);
  const dayEntries = entries.filter((entry) => entry.dayOfWeek === selectedDay).sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <View>
      <PageTitle eyebrow="ACADEMIC SCHEDULE" title="Class timetable" subtitle="Your weekly classes, rooms and faculty." />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.daySelector}>
        {WEEKDAYS.map((day, index) => (
          <Pressable key={day} onPress={() => setSelectedDay(index)} style={[styles.dayChip, selectedDay === index && styles.dayChipActive]}>
            <Text style={[styles.dayChipShort, selectedDay === index && styles.dayChipTextActive]}>{day.slice(0, 3)}</Text>
            <View style={[styles.dayDot, daysWithClasses.has(index) && styles.dayDotPresent, selectedDay === index && styles.dayDotSelected]} />
          </Pressable>
        ))}
      </ScrollView>
      {loading ? <Card><ActivityIndicator color={C.green} /><Text style={styles.loadingInline}>Loading timetable</Text></Card> : null}
      {error && !entries.length ? <Card><Text style={styles.bodyText}>{error}</Text><PrimaryButton title="Retry" onPress={() => void retry()} /></Card> : null}
      {!loading && dayEntries.length === 0 ? <Card><EmptyText text={"No classes scheduled for " + WEEKDAYS[selectedDay] + "."} /></Card> : null}
      {dayEntries.map((entry, index) => (
        <Card key={entry.id} style={styles.timetableCard}>
          <View style={styles.timeColumn}>
            <Text style={styles.timeStart}>{entry.startTime}</Text>
            <Text style={styles.timeEnd}>{entry.endTime}</Text>
          </View>
          <View style={styles.timetableDivider} />
          <View style={styles.timetableDetails}>
            <Text style={styles.listMeta}>{entry.course.code}</Text>
            <Text style={styles.timetableCourse}>{entry.course.name}</Text>
            <Text style={styles.listMeta}>{entry.room || "Room not assigned"}{entry.faculty ? " · " + entry.faculty : ""}</Text>
          </View>
          <View style={styles.classIndex}><Text style={styles.classIndexText}>{index + 1}</Text></View>
        </Card>
      ))}
    </View>
  );
}

function LearningScreen({
  dashboard,
  portal,
}: {
  dashboard: StudentDashboardData | null;
  portal: StudentPortalData | null;
}) {
  const assignments = portal?.assignments || [];
  const marks = portal?.marks || [];

  return (
    <View>
      <PageTitle eyebrow="COURSEWORK AND PROGRESS" title="Learning" subtitle="Assignments, internal marks and course performance." />
      <View style={styles.metricsGrid}>
        <MetricCard label="Courses" value={String(portal?.courseOfferings?.length ?? marks.length)} detail="Current offerings" tone="green" />
        <MetricCard label="Assignments" value={String(assignments.length || dashboard?.assignments?.length || 0)} detail="In your workspace" tone="neutral" />
      </View>
      <SectionHeading title="Assignments" />
      <Card>
        {assignments.length ? assignments.map((item, index) => (
          <View key={item.id} style={[styles.listRow, index === assignments.length - 1 && styles.listRowLast]}>
            <View style={styles.listMain}>
              <Text style={styles.listTitle}>{item.title}</Text>
              <Text style={styles.listMeta}>{item.course.code} · Due {dateLabel(item.dueDate)}</Text>
            </View>
            <StatusPill label={item.overdue ? "Overdue" : item.submission ? "Submitted" : item.status || "Pending"} />
          </View>
        )) : <EmptyText text="No assignments are currently available." />}
      </Card>
      <SectionHeading title="Internal marks" />
      <Card>
        {marks.length ? marks.map((item, index) => (
          <View key={item.courseOfferingId} style={[styles.markRow, index === marks.length - 1 && styles.listRowLast]}>
            <View style={styles.listMain}>
              <Text style={styles.listTitle}>{item.course.name}</Text>
              <Text style={styles.listMeta}>{item.course.code} · {item.course.credits} credits</Text>
            </View>
            <View style={styles.markValueBox}>
              <Text style={styles.markValue}>{item.totalObtained}/{item.totalMax}</Text>
              <Text style={styles.listMeta}>{Math.round(item.percentage)}%</Text>
            </View>
          </View>
        )) : <EmptyText text="Marks will appear when your institution publishes them." />}
      </Card>
    </View>
  );
}

function FeesScreen({ portal }: { portal: StudentPortalData | null }) {
  const fees = portal?.fees || [];
  const totalAmount = fees.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalPaid = fees.reduce((sum, item) => sum + Number(item.paid || 0), 0);
  const balance = fees.reduce((sum, item) => sum + Number(item.balance || 0), 0);

  return (
    <View>
      <PageTitle eyebrow="STUDENT ACCOUNTS" title="Fees and payments" subtitle="Review your fee dues and recorded transactions." />
      <Card style={styles.feeSummary}>
        <Text style={styles.cardEyebrow}>TOTAL OUTSTANDING</Text>
        <Text style={styles.feeBalance}>{money(balance)}</Text>
        <View style={styles.feeStats}>
          <View style={styles.feeStat}><Text style={styles.feeStatValue}>{money(totalAmount)}</Text><Text style={styles.listMeta}>Total fees</Text></View>
          <View style={styles.feeStat}><Text style={styles.feeStatValue}>{money(totalPaid)}</Text><Text style={styles.listMeta}>Paid</Text></View>
        </View>
      </Card>
      <SectionHeading title="Fee records" />
      <Card>
        {fees.length ? fees.map((fee, index) => (
          <View key={fee.id} style={[styles.feeRow, index === fees.length - 1 && styles.listRowLast]}>
            <View style={styles.listMain}>
              <Text style={styles.listTitle}>{fee.title}</Text>
              <Text style={styles.listMeta}>{fee.dueDate ? "Due " + dateLabel(fee.dueDate) : "No due date"} · {fee.status}</Text>
              <Text style={styles.feeSmall}>{money(fee.paid)} paid of {money(fee.amount)}</Text>
            </View>
            <Text style={[styles.feeDue, fee.balance > 0 ? styles.feeDueOpen : styles.feeDuePaid]}>{money(fee.balance)}</Text>
          </View>
        )) : <EmptyText text="No fee records are available." />}
      </Card>
      <Text style={styles.noticeText}>Payments are recorded by your institution’s existing finance system. This app does not create a separate student ledger.</Text>
    </View>
  );
}

function MoreScreen({
  page,
  user,
  portal,
  onOpen,
  onLogout,
  onMarkRead,
  onMarkAllRead,
}: {
  page: MorePage;
  user: AuthUser;
  portal: StudentPortalData | null;
  onOpen: (page: MorePage) => void;
  onLogout: () => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}) {
  if (page === "notifications") {
    const items = portal?.notifications?.items || [];
    return (
      <View>
        <BackHeader title="Notifications" onBack={() => onOpen("menu")} action={items.some((item) => !item.readAt) ? "Mark all read" : undefined} onAction={() => void onMarkAllRead()} />
        <Card>
          {items.length ? items.map((item, index) => (
            <Pressable key={item.id} onPress={() => { if (!item.readAt) void onMarkRead(item.id); }} style={[styles.notificationRow, index === items.length - 1 && styles.listRowLast]}>
              <View style={[styles.readIndicator, !item.readAt && styles.readIndicatorUnread]} />
              <View style={styles.listMain}>
                <Text style={styles.listTitle}>{item.title}</Text>
                <Text style={styles.bodyText}>{item.body}</Text>
                <Text style={styles.listMeta}>{dateLabel(item.createdAt)}</Text>
              </View>
            </Pressable>
          )) : <EmptyText text="You have no notifications." />}
        </Card>
      </View>
    );
  }

  if (page === "exams") {
    const exams = portal?.exams || [];
    return (
      <View>
        <BackHeader title="Examinations and results" onBack={() => onOpen("menu")} />
        <Card>
          {exams.length ? exams.map((exam, index) => (
            <View key={exam.id} style={[styles.listRow, index === exams.length - 1 && styles.listRowLast]}>
              <View style={styles.listMain}>
                <Text style={styles.listTitle}>{exam.title}</Text>
                <Text style={styles.listMeta}>{exam.course.code} · {dateLabel(exam.examDate)}</Text>
              </View>
              <View style={styles.markValueBox}>
                <Text style={styles.markValue}>{exam.result ? String(exam.result.marks) : "—"}</Text>
                <Text style={styles.listMeta}>{exam.result ? "Published" : "Pending"}</Text>
              </View>
            </View>
          )) : <EmptyText text="No examination records are available." />}
        </Card>
      </View>
    );
  }

  if (page === "documents") {
    const documents = portal?.documents || [];
    return (
      <View>
        <BackHeader title="My documents" onBack={() => onOpen("menu")} />
        <Card>
          {documents.length ? documents.map((document, index) => (
            <Pressable key={document.id} onPress={() => {
              void Linking.openURL(document.url).catch(() => Alert.alert("Unable to open document", "Please try again or contact your institution."));
            }} style={[styles.listRow, index === documents.length - 1 && styles.listRowLast]}>
              <View style={styles.listMark}><Text style={styles.listMarkText}>D</Text></View>
              <View style={styles.listMain}>
                <Text style={styles.listTitle}>{document.title}</Text>
                <Text style={styles.listMeta}>{document.type} · {dateLabel(document.createdAt)}</Text>
              </View>
              <Text style={styles.openGlyph}>↗</Text>
            </Pressable>
          )) : <EmptyText text="Your institution has not shared any documents yet." />}
        </Card>
      </View>
    );
  }

  if (page === "profile") {
    const student = portal?.student;
    const profile = student?.profile;
    return (
      <View>
        <BackHeader title="My profile" onBack={() => onOpen("menu")} />
        <Card>
          <Text style={styles.profileName}>{(student?.firstName || user.firstName) + " " + (student?.lastName || user.lastName)}</Text>
          <Text style={styles.listMeta}>{student?.email || user.email}</Text>
          <Divider />
          <ProfileField label="Student ID" value={user.idNumber} />
          <ProfileField label="Admission number" value={profile?.admissionNumber} />
          <ProfileField label="Phone" value={student?.phone} />
          <ProfileField label="Programme" value={portal?.enrollment?.program?.name} />
          <ProfileField label="Academic year" value={portal?.enrollment?.academicYear?.name} />
          <ProfileField label="Semester" value={portal?.enrollment?.section?.semester?.name} />
          <ProfileField label="Section" value={portal?.enrollment?.section?.name} />
          <ProfileField label="Guardian" value={profile?.guardianName} />
          <ProfileField label="Guardian phone" value={profile?.guardianPhone} />
          <ProfileField label="Address" value={[profile?.address, profile?.city, profile?.state].filter(Boolean).join(", ")} />
        </Card>
        <PrimaryButton title="Sign out" variant="outline" onPress={() => void onLogout()} />
      </View>
    );
  }

  const unread = portal?.notifications?.unread || 0;
  return (
    <View>
      <PageTitle eyebrow="ACCOUNT AND SERVICES" title="More" subtitle="Your student information and campus services." />
      <Card style={styles.moreMenuCard}>
        <MenuRow title="Notifications" description={unread ? unread + " unread updates" : "Campus announcements and updates"} marker="N" onPress={() => onOpen("notifications")} />
        <MenuRow title="Examinations and results" description="Exam schedule and published marks" marker="E" onPress={() => onOpen("exams")} />
        <MenuRow title="My documents" description="Documents shared by your institution" marker="D" onPress={() => onOpen("documents")} />
        <MenuRow title="My profile" description="Personal and academic information" marker="P" onPress={() => onOpen("profile")} last />
      </Card>
      <Card style={styles.accountCard}>
        <Text style={styles.cardEyebrow}>SIGNED IN AS</Text>
        <Text style={styles.listTitle}>{user.firstName + " " + user.lastName}</Text>
        <Text style={styles.listMeta}>{user.email}</Text>
        <PrimaryButton title="Sign out" variant="outline" onPress={() => void onLogout()} />
      </Card>
    </View>
  );
}

function PageTitle({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  return (
    <View style={styles.pageTitleBlock}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.pageTitle}>{title}</Text>
      <Text style={styles.pageSubtitle}>{subtitle}</Text>
    </View>
  );
}

function SectionHeading({ title, actionLabel }: { title: string; actionLabel?: string }) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel ? <Text style={styles.sectionAction}>{actionLabel}</Text> : null}
    </View>
  );
}

function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

function MetricCard({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: "green" | "amber" | "neutral" }) {
  const toneStyle = tone === "green" ? styles.metricGreen : tone === "amber" ? styles.metricAmber : styles.metricNeutral;
  return (
    <View style={[styles.metricCard, toneStyle]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </View>
  );
}

function ClassRow({ time, code, title, meta, last }: { time: string; code: string; title: string; meta: string; last: boolean }) {
  return (
    <View style={[styles.classRow, last && styles.listRowLast]}>
      <View style={styles.classTimeBox}><Text style={styles.classTime}>{time}</Text></View>
      <View style={styles.listMain}>
        <Text style={styles.listMeta}>{code}</Text>
        <Text style={styles.listTitle}>{title}</Text>
        <Text style={styles.listMeta}>{meta}</Text>
      </View>
    </View>
  );
}

function StatusPill({ label }: { label: string }) {
  const normalized = label.toLowerCase();
  const tone = normalized.includes("overdue") ? styles.statusRed : normalized.includes("submitted") || normalized.includes("complete") ? styles.statusGreen : styles.statusAmber;
  return <View style={[styles.statusPill, tone]}><Text style={styles.statusText}>{label}</Text></View>;
}

function EmptyText({ text }: { text: string }) {
  return <Text style={styles.emptyText}>{text}</Text>;
}

function FieldLabel({ label }: { label: string }) {
  return <Text style={styles.fieldLabel}>{label}</Text>;
}

function PrimaryButton({
  title,
  onPress,
  busy = false,
  variant = "solid",
}: {
  title: string;
  onPress: () => void;
  busy?: boolean;
  variant?: "solid" | "outline";
}) {
  return (
    <Pressable disabled={busy} onPress={onPress} style={[styles.primaryButton, variant === "outline" && styles.outlineButton, busy && styles.buttonBusy]}>
      {busy ? <ActivityIndicator color={variant === "solid" ? "#FFFFFF" : C.green} /> : <Text style={[styles.primaryButtonText, variant === "outline" && styles.outlineButtonText]}>{title}</Text>}
    </Pressable>
  );
}

function TabButton({ active, label, glyph, count, onPress }: { active: boolean; label: string; glyph: string; count?: number; onPress: () => void }) {
  return (
    <Pressable style={styles.tabButton} onPress={onPress}>
      <View style={[styles.tabGlyphWrap, active && styles.tabGlyphWrapActive]}>
        <Text style={[styles.tabGlyph, active && styles.tabGlyphActive]}>{glyph}</Text>
        {count ? <View style={styles.tabBadge}><Text style={styles.tabBadgeText}>{count > 9 ? "9+" : count}</Text></View> : null}
      </View>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function BackHeader({ title, onBack, action, onAction }: { title: string; onBack: () => void; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.backHeader}>
      <Pressable onPress={onBack} style={styles.backButton}><Text style={styles.backGlyph}>‹</Text></Pressable>
      <Text style={styles.backTitle}>{title}</Text>
      {action ? <Pressable onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
    </View>
  );
}

function MenuRow({ title, description, marker, onPress, last }: { title: string; description: string; marker: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.menuRow, last && styles.listRowLast]}>
      <View style={styles.listMark}><Text style={styles.listMarkText}>{marker}</Text></View>
      <View style={styles.listMain}>
        <Text style={styles.listTitle}>{title}</Text>
        <Text style={styles.listMeta}>{description}</Text>
      </View>
      <Text style={styles.openGlyph}>›</Text>
    </Pressable>
  );
}

function ProfileField({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={styles.profileField}>
      <Text style={styles.profileLabel}>{label}</Text>
      <Text style={styles.profileValue}>{value || "—"}</Text>
    </View>
  );
}

function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.canvas },
  appFrame: { flex: 1, backgroundColor: C.canvas },
  topBar: { minHeight: 66, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.canvas },
  brandMark: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  brandLetter: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  brandCopy: { marginLeft: 10, flex: 1 },
  brandName: { color: C.ink, fontSize: 14, fontWeight: "900", letterSpacing: 1.5 },
  brandCaption: { color: C.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1.8, marginTop: 2 },
  avatarButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.greenSoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: C.green, fontSize: 15, fontWeight: "800" },
  contentScroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 28 },
  homeIntroRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20 },
  homeIntroCopy: { flex: 1, paddingRight: 12 },
  eyebrow: { color: C.green, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  homeTitle: { color: C.ink, fontSize: 28, fontWeight: "800", letterSpacing: -0.8, marginTop: 6, flexShrink: 1 },
  homeSubtitle: { color: C.muted, fontSize: 13, marginTop: 5, flexShrink: 1 },
  notificationButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  notificationGlyph: { color: C.green, fontSize: 26, lineHeight: 29 },
  notificationDot: { position: "absolute", top: 8, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: C.red },
  metricsGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10, marginBottom: 13 },
  metricCard: { width: "48%", minWidth: 0, minHeight: 110, borderRadius: 16, padding: 13, borderWidth: 1 },
  metricGreen: { backgroundColor: C.greenSoft, borderColor: "#D7E5D8" },
  metricAmber: { backgroundColor: C.amberSoft, borderColor: "#F0E2C8" },
  metricNeutral: { backgroundColor: C.surface, borderColor: C.border },
  metricLabel: { color: C.muted, fontSize: 11, fontWeight: "700" },
  metricValue: { color: C.ink, fontSize: 22, fontWeight: "800", marginTop: 10, flexShrink: 1 },
  metricDetail: { color: C.muted, fontSize: 10, marginTop: 3 },
  card: { backgroundColor: C.surface, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 16, marginBottom: 12 },
  attendanceCard: { padding: 18 },
  cardHeadingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardEyebrow: { color: C.muted, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  cardTitle: { color: C.ink, fontSize: 16, fontWeight: "800", marginTop: 5 },
  attendancePercent: { color: C.green, fontSize: 25, fontWeight: "900" },
  progressTrack: { height: 9, borderRadius: 10, backgroundColor: C.slate, overflow: "hidden", marginTop: 17, marginBottom: 9 },
  progressFill: { height: 9, backgroundColor: C.green, borderRadius: 10 },
  smallMuted: { color: C.muted, fontSize: 11 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14, marginBottom: 9, paddingHorizontal: 2 },
  sectionTitle: { color: C.ink, fontSize: 16, fontWeight: "800", flexShrink: 1 },
  sectionAction: { color: C.green, fontSize: 11, fontWeight: "800" },
  classRow: { flexDirection: "row", alignItems: "center", paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.border },
  classTimeBox: { width: 78, paddingVertical: 9, paddingHorizontal: 8, backgroundColor: C.greenSoft, borderRadius: 10, marginRight: 12 },
  classTime: { color: C.green, fontSize: 10, fontWeight: "800", textAlign: "center" },
  listMain: { flex: 1, minWidth: 0 },
  listTitle: { color: C.ink, fontSize: 13, fontWeight: "800" },
  listMeta: { color: C.muted, fontSize: 10, marginTop: 4, lineHeight: 15 },
  listRow: { flexDirection: "row", alignItems: "center", paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.border, gap: 10 },
  listRowLast: { borderBottomWidth: 0, paddingBottom: 2 },
  listMark: { width: 34, height: 34, borderRadius: 11, backgroundColor: C.greenSoft, alignItems: "center", justifyContent: "center" },
  listMarkText: { color: C.green, fontSize: 12, fontWeight: "900" },
  statusPill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20 },
  statusRed: { backgroundColor: C.redSoft },
  statusGreen: { backgroundColor: C.greenSoft },
  statusAmber: { backgroundColor: C.amberSoft },
  statusText: { color: C.ink, fontSize: 9, fontWeight: "800", textTransform: "capitalize" },
  emptyText: { color: C.muted, fontSize: 12, lineHeight: 18, paddingVertical: 8 },
  pageTitleBlock: { marginBottom: 18 },
  pageTitle: { color: C.ink, fontSize: 25, fontWeight: "900", letterSpacing: -0.6, marginTop: 6, flexShrink: 1 },
  pageSubtitle: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  daySelector: { gap: 7, paddingBottom: 14 },
  dayChip: { width: 47, height: 61, borderRadius: 13, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  dayChipActive: { backgroundColor: C.green, borderColor: C.green },
  dayChipShort: { color: C.muted, fontSize: 11, fontWeight: "800" },
  dayChipTextActive: { color: "#FFFFFF" },
  dayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "transparent", marginTop: 7 },
  dayDotPresent: { backgroundColor: C.green },
  dayDotSelected: { backgroundColor: "#FFFFFF" },
  timetableCard: { flexDirection: "row", alignItems: "center", paddingVertical: 15 },
  timeColumn: { width: 53 },
  timeStart: { color: C.ink, fontSize: 12, fontWeight: "900" },
  timeEnd: { color: C.muted, fontSize: 10, marginTop: 5 },
  timetableDivider: { width: 3, height: 43, borderRadius: 2, backgroundColor: C.greenSoft, marginHorizontal: 11 },
  timetableDetails: { flex: 1 },
  timetableCourse: { color: C.ink, fontSize: 13, fontWeight: "800", marginTop: 3, marginBottom: 2 },
  classIndex: { width: 25, height: 25, borderRadius: 8, backgroundColor: C.slate, alignItems: "center", justifyContent: "center" },
  classIndexText: { color: C.muted, fontSize: 10, fontWeight: "800" },
  markRow: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 13 },
  markValueBox: { alignItems: "flex-end", minWidth: 70 },
  markValue: { color: C.green, fontSize: 15, fontWeight: "900" },
  feeSummary: { backgroundColor: C.green, borderColor: C.green, padding: 19 },
  feeBalance: { color: "#FFFFFF", fontSize: 28, fontWeight: "900", marginTop: 9, flexShrink: 1 },
  feeStats: { flexDirection: "row", marginTop: 19, paddingTop: 14, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.22)" },
  feeStat: { flex: 1 },
  feeStatValue: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  feeRow: { flexDirection: "row", alignItems: "center", paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.border, gap: 10 },
  feeSmall: { color: C.muted, fontSize: 10, marginTop: 5 },
  feeDue: { fontSize: 13, fontWeight: "900", maxWidth: 112, flexShrink: 1, textAlign: "right" },
  feeDueOpen: { color: C.red },
  feeDuePaid: { color: C.green },
  noticeText: { color: C.muted, fontSize: 10, lineHeight: 15, marginTop: 2, paddingHorizontal: 3 },
  moreMenuCard: { paddingVertical: 3 },
  menuRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.border, gap: 11 },
  openGlyph: { color: C.green, fontSize: 19, fontWeight: "700", paddingHorizontal: 4 },
  accountCard: { marginTop: 5 },
  notificationRow: { flexDirection: "row", alignItems: "flex-start", borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 13, gap: 10 },
  readIndicator: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.border, marginTop: 5 },
  readIndicatorUnread: { backgroundColor: C.green },
  backHeader: { flexDirection: "row", alignItems: "center", marginBottom: 14, gap: 10 },
  backButton: { width: 34, height: 34, borderRadius: 11, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  backGlyph: { color: C.green, fontSize: 25, lineHeight: 27, marginTop: -3 },
  backTitle: { flex: 1, minWidth: 0, color: C.ink, fontSize: 18, fontWeight: "900" },
  profileName: { color: C.ink, fontSize: 18, fontWeight: "900" },
  profileField: { paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.border },
  profileLabel: { color: C.muted, fontSize: 10, fontWeight: "700" },
  profileValue: { color: C.ink, fontSize: 12, fontWeight: "700", marginTop: 5 },
  divider: { height: 1, backgroundColor: C.border, marginVertical: 15 },
  loadingInline: { textAlign: "center", color: C.muted, fontSize: 11, marginTop: 8 },
  errorCard: { borderColor: "#EBCBC6" },
  bodyText: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  errorText: { color: C.red, fontSize: 11, lineHeight: 16, marginTop: 12 },
  primaryButton: { minHeight: 48, borderRadius: 13, backgroundColor: C.green, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, marginTop: 14 },
  primaryButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "900" },
  outlineButton: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.green },
  outlineButtonText: { color: C.green },
  buttonBusy: { opacity: 0.75 },
  loadingScreen: { flex: 1, backgroundColor: C.canvas, alignItems: "center", justifyContent: "center" },
  loadingBrand: { width: 54, height: 54, borderRadius: 17, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  loadingBrandLetter: { color: "#FFFFFF", fontSize: 27, fontWeight: "900" },
  loadingTitle: { color: C.ink, fontSize: 15, fontWeight: "900", letterSpacing: 2.5, marginTop: 13 },
  loadingLabel: { color: C.muted, fontSize: 11, marginTop: 12 },
  loginSafe: { flex: 1, backgroundColor: C.canvas },
  loginContent: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 23, paddingVertical: 24 },
  loginBrandRow: { flexDirection: "row", alignItems: "center", marginBottom: 32 },
  brandMarkLarge: { width: 48, height: 48, borderRadius: 15, backgroundColor: C.green, alignItems: "center", justifyContent: "center", marginRight: 12 },
  brandLetterLarge: { color: "#FFFFFF", fontSize: 25, fontWeight: "900" },
  brandNameLarge: { color: C.ink, fontSize: 17, fontWeight: "900", letterSpacing: 1.9 },
  brandCaptionLarge: { color: C.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1.4, marginTop: 3 },
  loginIntro: { marginBottom: 22 },
  loginEyebrow: { color: C.green, fontSize: 9, fontWeight: "900", letterSpacing: 1.5 },
  loginTitle: { color: C.ink, fontSize: 29, fontWeight: "900", letterSpacing: -0.8, marginTop: 8, flexShrink: 1 },
  loginSubtitle: { color: C.muted, fontSize: 12, lineHeight: 19, marginTop: 8, maxWidth: 300 },
  loginCard: { padding: 16, backgroundColor: C.surface, borderRadius: 20, borderWidth: 1, borderColor: C.border },
  fieldLabel: { color: C.ink, fontSize: 11, fontWeight: "800", marginBottom: 7, marginTop: 11 },
  input: { minHeight: 49, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 13, color: C.ink, backgroundColor: "#FCFCFA", fontSize: 13 },
  cancelMfa: { alignItems: "center", paddingVertical: 14 },
  cancelMfaText: { color: C.green, fontSize: 11, fontWeight: "800" },
  loginFoot: { textAlign: "center", color: C.muted, fontSize: 10, lineHeight: 16, marginTop: 20, paddingHorizontal: 12 },
  tabBar: { minHeight: 67, paddingHorizontal: 6, flexDirection: "row", justifyContent: "space-around", alignItems: "center", borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.surface, paddingBottom: Platform.OS === "ios" ? 3 : 5 },
  tabButton: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", paddingTop: 7 },
  tabGlyphWrap: { minWidth: 39, height: 29, borderRadius: 11, alignItems: "center", justifyContent: "center", position: "relative" },
  tabGlyphWrapActive: { backgroundColor: C.greenSoft },
  tabGlyph: { color: C.muted, fontSize: 18, fontWeight: "700" },
  tabGlyphActive: { color: C.green },
  tabLabel: { color: C.muted, fontSize: 9, fontWeight: "700", marginTop: 3 },
  tabLabelActive: { color: C.green, fontWeight: "900" },
  tabBadge: { position: "absolute", top: -4, right: -3, minWidth: 14, height: 14, borderRadius: 7, paddingHorizontal: 3, backgroundColor: C.red, alignItems: "center", justifyContent: "center" },
  tabBadgeText: { color: "#FFFFFF", fontSize: 8, fontWeight: "900" },
});