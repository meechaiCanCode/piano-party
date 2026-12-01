"use client";

import Link from "next/link";
import styles from "./navbar.module.css";
import { User } from "@/server/db/user";
import { HamburgerMenu } from "../HamburgerMenu";
import { useRouter } from "next/navigation"

export function Navbar({ user }: { user: User | null }){
  const router = useRouter();

  function search(query : string)
  {
    router.push(`/home?search=${query}`);
  }

  return (
      <div className={styles.navbar}>
      <Link href={user ? "/home" : "/"} className={styles.title}><span className={styles.logo} aria-hidden="true" />Piano Party</Link>
        <input type="text" className={styles.search} placeholder="Search Title, Composer, Genre" 
        onKeyDown={(e)=> {
          if (e.key == "Enter") {
            search(e.currentTarget.value);
          }
        }}
        ></input>
        {user ? (
        <div className={styles.userActions}>
          <span className={styles.streak}>
            {/* Inlined from /images/Streak.svg so its colors follow the theme (see .flame in navbar.module.css). */}
            <svg className={user.streak > 0 ? styles.flame : `${styles.flame} ${styles.flameInactive}`}
                 viewBox="2 0 20 27" role="img" aria-label="Streak">
              <path d="M12 1C13.2 5.2 18.2 8.3 19.6 13.2C21.4 19.6 17.4 26 12 26C6.6 26 2.6 21.6 3.5 16.2C4.1 12.6 6.4 10.6 7.4 7.9C8.4 10.3 9 11.8 10 12.4C10 8.6 10.9 4.6 12 1Z" />
              {user.streak > 0 && (
                <path className={styles.flameCore} d="M12.2 13.2C13.4 16.2 16.2 17.8 16.2 21.2C16.2 23.7 14.3 25.2 12 25.2C9.7 25.2 7.8 23.6 7.8 21.2C7.8 18.6 10.3 17.4 10.9 15.4C11.6 16.4 11.9 14.6 12.2 13.2Z" />
              )}
            </svg>
            {user.streak}
          </span>
          <HamburgerMenu username={user.username} isAdmin={user.isAdmin}/>
        </div>
        ) : (
            <div className={styles.authButtons}>
              <Link href="/signup" className={styles.account}>
                Signup
              </Link>

            <Link href="/login" className={styles.account}>
              Login
            </Link>
          </div>
        )}
      </div>
  );
}
