import { notFound } from "next/navigation";
import { pool } from "@/server/db";
import { renderScore } from "@/server/renderScore";
import PianoKeyboard from "./PianoKeyboard";

import SongPlayer from "./SongPlayer";
import styles from "./page.module.css";

export default async function SongPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    if (!/^\d+$/.test(id) || Number(id) > 2147483647) notFound();

    const { rows } = await pool.query(
        `SELECT title, composer, style, tempo, key_tonic, key_mode,
                time_numerator, time_denominator, difficulty, file_path
         FROM songs
         WHERE id = $1`,
        [id]
    );

    const song = rows[0];
    if (!song) notFound();

    const score = await renderScore(song.file_path);

    const details = [
        ["Composer", song.composer || "Unknown"],
        ["Genre", song.style || "Unspecified"],
        ["Tempo", song.tempo != null ? `${song.tempo} BPM` : "Unknown"],
        ["Key", [song.key_tonic, song.key_mode].filter(Boolean).join(" ") || "Unknown"],
        ["Time signature", song.time_numerator && song.time_denominator
            ? `${song.time_numerator}/${song.time_denominator}`
            : "Unknown"],
        ["Difficulty", song.difficulty ?? "Unrated"],
    ];

    return (
        <main>
            <article className={styles.song}>
                <div className={`card ${styles.sheet}`}>
                    <h1>{song.title}</h1>
                    <dl className={styles.details}>
                        {details.map(([label, value]) => (
                            <div key={label}>
                                <dt>{label}</dt>
                                <dd>{value}</dd>
                            </div>
                        ))}
                    </dl>
                    {score ? (
                        <SongPlayer key={id} songId={Number(id)} {...score} />
                    ) : (
                        <>
                            <p>Sheet music could not be loaded.</p>
                            <PianoKeyboard />
                        </>
                    )}
                </div>
            </article>
        </main>
    );
}
