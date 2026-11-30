import { getTheme } from "../getTheme";
import { ThemePicker } from "./themePicker";
import styles from "./settings.module.css";

export default async function SettingsPage() {
  const theme = await getTheme();
  return (
    <main className={styles.page}>
      <div className={`card ${styles.panel}`}>
        <h1>Themes</h1>
        <ThemePicker current={theme} />
      </div>
    </main>
  );
}
