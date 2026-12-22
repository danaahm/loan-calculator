import { type LoanCategory } from "../types/loan";

export type ThemeColors = {
  page: string;
  card: string;
  header: string;
  headerBorder: string;
  cardBorder: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  primary: string;
  primarySoft: string;
  accentText: string;
  accentTextStrong: string;
  accentTextDeep: string;
  inputBg: string;
  headerTint: string;
  headerTintBorder: string;
  headerToggleBorder: string;
  danger: string;
  dangerBg: string;
  dangerBorder: string;
  warning: string;
  warningBg: string;
  /**
   * Solid-fill counterparts of `warning`/`danger`, used by the header due dot.
   * The chip colours are tuned as text on a tinted background and read muddy at
   * dot size, where amber and red have to stay apart at a glance.
   */
  dueDotSoon: string;
  dueDotUrgent: string;
  errorText: string;
  savingsBg: string;
  savingsBorder: string;
  savingsText: string;
  extraText: string;
  tooltipBg: string;
  chartLine: string;
  chartTooltipLine: string;
  pieInset: string;
  modalBackdrop: string;
  snackbarBg: string;
  navButtonBg: string;
  gridHeaderBg: string;
  gridOddRow: string;
  keyNumberBg: string;
  keyNumberText: string;
  keyOpBg: string;
  keyOpText: string;
  keyFnBg: string;
  keyFnText: string;
  keyEqualsBg: string;
  keyEqualsText: string;
  calcDisplayBg: string;
  switchTrackOff: string;
  switchTrackOn: string;
  switchThumb: string;
  /** The live repayment card: white text on a blue-to-indigo gradient. */
  heroGradientStart: string;
  heroGradientEnd: string;
  heroText: string;
  heroTextMuted: string;
  heroDivider: string;
  heroPillBg: string;
  heroPillBorder: string;
  /** Track and selected segment of a one-line option picker. */
  segmentTrack: string;
  segmentThumb: string;
  /** The floating tab bar: see-through where a blur is drawn, solid elsewhere. */
  glass: string;
  glassSolid: string;
  glassBorder: string;
  glassShadow: string;
};

export const lightColors: ThemeColors = {
  page: "#f3f4f6",
  card: "#ffffff",
  header: "#ffffff",
  headerBorder: "#e5e7eb",
  cardBorder: "#dbeafe",
  border: "#e5e7eb",
  borderStrong: "#d1d5db",
  text: "#111827",
  textSecondary: "#374151",
  textMuted: "#6b7280",
  textInverse: "#ffffff",
  primary: "#2563eb",
  primarySoft: "#dbeafe",
  accentText: "#1e3a8a",
  accentTextStrong: "#1d4ed8",
  accentTextDeep: "#1e40af",
  inputBg: "#f9fafb",
  headerTint: "#eff6ff",
  headerTintBorder: "#dbeafe",
  headerToggleBorder: "#bfdbfe",
  danger: "#b91c1c",
  dangerBg: "#fef2f2",
  dangerBorder: "#fecaca",
  warning: "#92400e",
  warningBg: "#fef3c7",
  dueDotSoon: "#d97706",
  dueDotUrgent: "#dc2626",
  errorText: "#dc2626",
  savingsBg: "rgba(139, 228, 172, 0.5)",
  savingsBorder: "rgba(92, 228, 141, 0.5)",
  savingsText: "#14532d",
  extraText: "#047857",
  tooltipBg: "#f8fafc",
  chartLine: "#e5e7eb",
  chartTooltipLine: "rgba(17,24,39,0.28)",
  pieInset: "#ffffff",
  modalBackdrop: "rgba(17,24,39,0.45)",
  snackbarBg: "rgba(17,24,39,0.9)",
  navButtonBg: "#f9fafb",
  gridHeaderBg: "#f3f4f6",
  gridOddRow: "#f9fafb",
  keyNumberBg: "#f3f4f6",
  keyNumberText: "#111827",
  keyOpBg: "#dbeafe",
  keyOpText: "#1d4ed8",
  keyFnBg: "#e5e7eb",
  keyFnText: "#374151",
  keyEqualsBg: "#2563eb",
  keyEqualsText: "#ffffff",
  calcDisplayBg: "#ffffff",
  switchTrackOff: "#d1d5db",
  switchTrackOn: "#93c5fd",
  switchThumb: "#ffffff",
  heroGradientStart: "#2563eb",
  heroGradientEnd: "#4338ca",
  heroText: "#ffffff",
  heroTextMuted: "rgba(255,255,255,0.86)",
  heroDivider: "rgba(255,255,255,0.28)",
  heroPillBg: "rgba(255,255,255,0.16)",
  heroPillBorder: "rgba(255,255,255,0.45)",
  segmentTrack: "#eef1f6",
  segmentThumb: "#ffffff",
  glass: "rgba(255,255,255,0.72)",
  glassSolid: "rgba(255,255,255,0.97)",
  glassBorder: "rgba(15,23,42,0.10)",
  glassShadow: "rgba(15,23,42,0.18)",
};

export const darkColors: ThemeColors = {
  page: "#0f172a",
  card: "#1e293b",
  header: "#1e293b",
  headerBorder: "#334155",
  cardBorder: "#334155",
  border: "#334155",
  borderStrong: "#475569",
  text: "#f8fafc",
  textSecondary: "#cbd5e1",
  textMuted: "#94a3b8",
  textInverse: "#ffffff",
  primary: "#3b82f6",
  primarySoft: "#1e3a8a",
  accentText: "#93c5fd",
  accentTextStrong: "#60a5fa",
  accentTextDeep: "#93c5fd",
  inputBg: "#0f172a",
  headerTint: "#1e3a5f",
  headerTintBorder: "#1e40af",
  headerToggleBorder: "#3b82f6",
  danger: "#f87171",
  dangerBg: "#7f1d1d",
  dangerBorder: "#991b1b",
  warning: "#fbbf24",
  warningBg: "#78350f",
  dueDotSoon: "#fbbf24",
  dueDotUrgent: "#f87171",
  errorText: "#f87171",
  savingsBg: "rgba(16, 185, 129, 0.18)",
  savingsBorder: "rgba(16, 185, 129, 0.35)",
  savingsText: "#86efac",
  extraText: "#34d399",
  tooltipBg: "#0f172a",
  chartLine: "#334155",
  chartTooltipLine: "rgba(248,250,252,0.35)",
  pieInset: "#1e293b",
  modalBackdrop: "rgba(2,6,23,0.62)",
  snackbarBg: "rgba(15,23,42,0.94)",
  navButtonBg: "#0f172a",
  gridHeaderBg: "#0f172a",
  gridOddRow: "#162032",
  keyNumberBg: "#334155",
  keyNumberText: "#f8fafc",
  keyOpBg: "#1e3a8a",
  keyOpText: "#93c5fd",
  keyFnBg: "#475569",
  keyFnText: "#e2e8f0",
  keyEqualsBg: "#2563eb",
  keyEqualsText: "#ffffff",
  calcDisplayBg: "#0f172a",
  switchTrackOff: "#475569",
  switchTrackOn: "#2563eb",
  switchThumb: "#f8fafc",
  heroGradientStart: "#1d4ed8",
  heroGradientEnd: "#3730a3",
  heroText: "#ffffff",
  heroTextMuted: "rgba(255,255,255,0.86)",
  heroDivider: "rgba(255,255,255,0.24)",
  heroPillBg: "rgba(255,255,255,0.14)",
  heroPillBorder: "rgba(255,255,255,0.4)",
  segmentTrack: "#0f172a",
  segmentThumb: "#334155",
  glass: "rgba(30,41,59,0.72)",
  glassSolid: "rgba(30,41,59,0.97)",
  glassBorder: "rgba(226,232,240,0.16)",
  glassShadow: "rgba(0,0,0,0.5)",
};

interface LoanTypeTint {
  icon: string;
  background: string;
}

/** One colour per loan type, so a loan is recognised before its name is read. */
export const loanTypeTints: Record<
  "light" | "dark",
  Record<LoanCategory, LoanTypeTint>
> = {
  light: {
    home: { icon: "#2563eb", background: "#dbeafe" },
    investment: { icon: "#7c3aed", background: "#ede9fe" },
    car: { icon: "#0e7490", background: "#cffafe" },
    solar: { icon: "#b45309", background: "#fef3c7" },
    personal: { icon: "#047857", background: "#d1fae5" },
    other: { icon: "#475569", background: "#e2e8f0" },
  },
  dark: {
    home: { icon: "#93c5fd", background: "#1e3a8a" },
    investment: { icon: "#c4b5fd", background: "#4c1d95" },
    car: { icon: "#67e8f9", background: "#164e63" },
    solar: { icon: "#fcd34d", background: "#78350f" },
    personal: { icon: "#6ee7b7", background: "#064e3b" },
    other: { icon: "#cbd5e1", background: "#475569" },
  },
};
