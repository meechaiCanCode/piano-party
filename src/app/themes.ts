// Shared by server code (layout, actions) and the client ThemePicker,
// so it must stay a plain module: no "use client" / "use server".
export const THEMES = [
  { id: "light", label: "light" },
  { id: "dark", label: "dark" },
  { id: "gruvbox", label: "gruvbox" },
  { id: "nord", label: "nord" },
  { id: "sonokai", label: "sonokai" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const isTheme = (t: string): t is ThemeId =>
  THEMES.some((x) => x.id === t);
