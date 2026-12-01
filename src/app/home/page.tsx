import Link from "next/link";
import { pool } from "@/server/db";
import { getCurrentUser } from "@/server/db/session";
import { getBestAttemptsForUser } from "@/server/db/statistics";
import { accuracy, grade } from "../songs/[id]/scoring";
import styles from "./page.module.css";

type Song = {
  id: number;
  title: string;
  composer: string | null;
  style: string | null;
  difficulty: number | null;
};

export default async function Home({ searchParams, }: {
    searchParams: Promise<{ search?: string, page?: string }>; }) {

    const params = await searchParams;
    const requestedPage = Number(params.page);
    const searchQuery = String(params.search ?? "").trim();
    const page = requestedPage > 0 ? requestedPage : 1;

  const { rows: songs } = await pool.query<Song>(
    `SELECT id, title, composer, style, difficulty
        FROM songs
        WHERE title ILIKE $1
            OR composer ILIKE $1
            OR style ILIKE $1
        ORDER BY difficulty
        LIMIT 21 OFFSET $2`,
        [`%${searchQuery}%`, (page - 1) * 20]
    );

  const visibleSongs = songs.slice(0, 20);
  const user = await getCurrentUser();
  const bestAttempts = await getBestAttemptsForUser(user?.id ?? null, visibleSongs.map((song) => song.id));

  return (
    <main className={styles.page}>
      <h1>Browse Songs</h1>

      <div className={styles.grid}>
        {visibleSongs.map((song) => {
          const best = bestAttempts.get(song.id);
          const acc = best ? accuracy(best.notesHit, best.notesMissed) : 0;
          const letter = best ? grade(acc) : null;
          return (
          <Link key={song.id} href={`/songs/${song.id}`} className={`card ${styles.card}`}>
            <h2>{song.title}</h2>
            <p>{song.composer || "Unknown composer"}</p>
            <div className={styles.meta}>
              <span>{song.style || "Unspecified genre"}</span>
              <span className={styles.difficulty}>Difficulty: {song.difficulty == null ? "N/A" : Math.round(song.difficulty)}</span>
            </div>
            {best && letter ? (
              <div className={styles.best}>
                <span className={`${styles.grade} ${styles[`grade${letter}`]}`}>{letter}</span>
                <dl className={styles.stats}>
                  <div><dt>Score</dt><dd>{Math.round(best.score).toLocaleString()}</dd></div>
                  <div><dt>Combo</dt><dd>{best.maxCombo}x</dd></div>
                  <div><dt>Acc</dt><dd>{acc.toFixed(1)}%</dd></div>
                </dl>
              </div>
            ) : (
              <div className={`${styles.best} ${styles.unplayed}`}>Not played</div>
            )}
          </Link>
          );
        })}
      </div>
      {/* Empty spans keep "Page N" centered when there's no prev/next */}
      <nav className={`card ${styles.pages}`}>
        {page > 1 ? <Link href={`/home?search=${searchQuery}&page=${page - 1}`}>Previous</Link> : <span />}
        <span>Page {page}</span>
        {songs.length > 20 ? <Link href={`/home?search=${searchQuery}&page=${page + 1}`}>Next</Link> : <span />}
      </nav>
    </main>
  );
}
