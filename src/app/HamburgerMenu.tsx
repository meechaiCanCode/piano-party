import Link from "next/link"
import styles from "./navbar/navbar.module.css";
import { logout } from "./logout/actions";

export function HamburgerMenu({
  username,
  isAdmin,
}: {
  username: string;
  isAdmin: boolean;
}) {
  return (
    <div className={styles.authButtons}>
      <Link className={styles.account} href="/profile">
        {username}
      </Link>
      <button
        id={styles.popover}
        popoverTarget="account-menu"
        className={styles.account}
        aria-label="Account menu"
      >
        {/* Inlined from /images/burger.svg so its colors follow the theme (see .burger in navbar.module.css). */}
        <svg className={styles.burger} viewBox="0 0 512 512" aria-hidden="true">
          <circle cx="256" cy="256" r="256" />
          <path d="M151.65,197.87c-23.78,0-43.13-19.35-43.13-43.13s19.35-43.13,43.13-43.13h208.7c23.78,0,43.13,19.35,43.13,43.13s-19.35,43.13-43.13,43.13h-208.7Z" />
          <path d="M151.65,299.13c-23.78,0-43.13-19.35-43.13-43.13s19.35-43.13,43.13-43.13h208.7c23.78,0,43.13,19.35,43.13,43.13s-19.35,43.13-43.13,43.13h-208.7Z" />
          <path d="M151.65,400.39c-23.78,0-43.13-19.35-43.13-43.13s19.35-43.13,43.13-43.13h208.7c23.78,0,43.13,19.35,43.13,43.13s-19.35,43.13-43.13,43.13h-208.7Z" />
        </svg>
      </button>
      <nav id="account-menu" popover="auto" className={styles.dropdown}>
        <Link href="/profile">Profile</Link>
        <Link href="/settings">Settings</Link>
        <a href="/friends">Friends</a>
        {isAdmin && <Link href="/admin">Admin Dashboard</Link>}
        <form action={logout}>
          <button type="submit">Log out</button>
        </form>
      </nav>
    </div>
  );
}
