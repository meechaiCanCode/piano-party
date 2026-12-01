"use client";
import { useEffect, useState } from "react";
import { THEMES, type ThemeId } from "../themes";
import { setTheme } from "./actions";
import styles from "./settings.module.css";

export function ThemePicker({ current }: { current: ThemeId }) {
  const [selected, setSelected] = useState(current);

  // Apply the selection to the whole page instantly (the cookie handles reloads).
  useEffect(() => {
    document.documentElement.dataset.theme = selected;
  }, [selected]);

  function choose(id: ThemeId) {
    setSelected(id);
    setTheme(id); // persisted
  }

  return (
    <div className={styles.grid}>
      {THEMES.map((t) => (
        <button
          key={t.id}
          data-theme={t.id}
          aria-pressed={selected === t.id}
          className={styles.swatch}
          onClick={() => choose(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
