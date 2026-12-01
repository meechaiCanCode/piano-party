"use server";
import { cookies } from "next/headers";
import { isTheme } from "../themes";
export async function setTheme(theme: string) {
  if (isTheme(theme)) {
    (await cookies()).set("theme", theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
}
