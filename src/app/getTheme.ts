import { cookies } from "next/headers";
import { isTheme, type ThemeId } from "./themes";

// Server-only: reads the saved theme cookie, falling back to "light".
export async function getTheme(): Promise<ThemeId> {
  const saved = (await cookies()).get("theme")?.value ?? "";
  return isTheme(saved) ? saved : "light";
}
