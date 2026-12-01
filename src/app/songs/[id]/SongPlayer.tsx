"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Score, ScoreSystem } from "@/server/renderScore";
import PianoKeyboard, { noteRange } from "./PianoKeyboard";
import styles from "./player.module.css";
import { saveAttempt } from "./actions";
import { hit, miss, wrong, newStats, rate, timing } from "./scoring";

const SAMPLE_MIDI = [21, 33, 45, 57, 69, 81, 93, 105];
const VISIBLE_SYSTEMS = 2;
const SYSTEM_PADDING = 4;
const HIGHLIGHT = "#6c6cff";
const LOOKAHEAD = 2;
const SCHEDULE_INTERVAL = 250;
const HIT_WINDOW = 0.15;
const CHORD_WINDOW = 0.03;

type Status = "idle" | "loading" | "counting" | "playing";
type Sample = { midi: number; buffer: AudioBuffer };
type Change = { at: number; key: string; delta: number; system?: number };
type Band = { width: number; offset: number };

function nearestSample(pitch: number, samples: Sample[]) {
    let best = samples[0];
    for (const sample of samples) {
        if (Math.abs(sample.midi - pitch) < Math.abs(best.midi - pitch)) {
            best = sample;
        }
    }
    return best;
}

// Move off-keyboard notes by whole octaves to the nearest end of the keyboard,
// so high notes stay in the top octave and low notes in the bottom one.
// The keyboard must span at least an octave.
function foldToKeyboard(pitch: number) {
    let key = pitch;
    while (key > noteRange.last) key -= 12;
    while (key < noteRange.first) key += 12;
    return key;
}

function systemY(
    pages: Score["pages"],
    bands: Band[],
    system: ScoreSystem,
    edge: "top" | "bottom",
) {
    const band = bands[system.page];
    return band.offset + (system[edge] - pages[system.page].viewBox.y) / band.width;
}

function camera(pages: Score["pages"], systems: ScoreSystem[]) {
    let total = 0;
    const bands = pages.map(page => {
        const width = page.viewBox.width || 1;
        const band = { width, offset: total };
        total += page.viewBox.height / width;
        return band;
    });

    let height = 0;
    const lastFirst = Math.max(0, systems.length - VISIBLE_SYSTEMS);
    for (let i = 0; i < systems.length && i <= lastFirst; i++) {
        const first = systems[i];
        const last = systems[Math.min(i + VISIBLE_SYSTEMS - 1, systems.length - 1)];
        const top = systemY(pages, bands, first, "top") - SYSTEM_PADDING / bands[first.page].width;
        const bottom = systemY(pages, bands, last, "bottom") + SYSTEM_PADDING / bands[last.page].width;
        height = Math.max(height, bottom - top);
    }

    return { bands, height: height || 1, total };
}

export default function SongPlayer({ pages, notes, systems, countIn, songId }: Score & { songId: number }) {
    const [status, setStatus] = useState<Status>("idle");
    const [system, setSystem] = useState(0);
    const [count, setCount] = useState(0);
    const [feedback, setFeedback] = useState("");
    const [error, setError] = useState("");
    const [hud, setHud] = useState({ score: 0, combo: 0, accuracy: 100 });
    const stats = useRef(newStats());
    const nextMiss = useRef(0);
    const startedAt = useRef<Date | null>(null);

    const stack = useRef<HTMLDivElement>(null);
    const heads = useRef(new Map<string, SVGElement[]>());
    const active = useRef(new Map<string, number>());
    const hits = useRef(new Set<number>());

    const audio = useRef<AudioContext | null>(null);
    const master = useRef<GainNode | null>(null);
    const samples = useRef<Sample[]>([]);
    const origin = useRef(0);
    const nextNote = useRef(0);
    const nextChange = useRef(0);
    const firstCandidate = useRef(0);
    const scheduler = useRef(0);
    const frame = useRef(0);
    const starting = useRef(false);

    const { bands, height, total } = useMemo(() => camera(pages, systems), [pages, systems]);

    const first = Math.min(system, Math.max(0, systems.length - VISIBLE_SYSTEMS));
    const visible = systems[first];
    const top = visible
        ? Math.max(0, systemY(pages, bands, visible, "top") - SYSTEM_PADDING / bands[visible.page].width)
        : 0;
    const scroll = total ? (top / total) * 100 : 0;

    const changes = useMemo(() => {
        const list: Change[] = [];
        for (const note of notes) {
            list.push({ at: note.start, key: note.key, delta: 1, system: note.system });
            list.push({ at: note.end, key: note.key, delta: -1 });
        }
        return list.sort((a, b) => a.at - b.at || b.delta - a.delta);
    }, [notes]);

    const keys = useMemo(() => notes.map(note => foldToKeyboard(note.pitch)), [notes]);

    // Keep the SVG elements stable when feedback or playback controls update.
    const scorePages = useMemo(() => pages.map((page, index) => (
        <div
            key={index}
            className={styles.page}
            dangerouslySetInnerHTML={{ __html: page.svg }}
        />
    )), [pages]);

    useEffect(() => {
        const found = new Map<string, SVGElement[]>();
        for (const head of stack.current?.querySelectorAll<SVGElement>("[data-note]") ?? []) {
            const key = head.getAttribute("data-note");
            if (!key) continue;

            const group = found.get(key);
            if (group) group.push(head);
            else found.set(key, [head]);
        }
        heads.current = found;
    }, [pages]);

    const stopTimers = useCallback(() => {
        window.clearInterval(scheduler.current);
        cancelAnimationFrame(frame.current);
    }, []);

    const closeAudio = useCallback(() => {
        stopTimers();
        const context = audio.current;
        audio.current = null;
        master.current = null;
        if (context && context.state !== "closed") void context.close();
    }, [stopTimers]);

    useEffect(() => closeAudio, [closeAudio]);

    function finish() {
        closeAudio();
        setCount(0);
        active.current.clear();
        for (const group of heads.current.values()) {
            for (const head of group) head.style.color = "";
        }
        setStatus("idle");
    }

    function updateHud() {
        const notesHit = hits.current.size;
        const judged = notesHit + stats.current.missed;
        setHud({
            score: stats.current.score,
            combo: stats.current.combo,
            accuracy: judged ? Math.round((notesHit / judged) * 100) : 100,
        });
    }

    // Settle every note before the given time, counting the unplayed ones as misses.
    function collectMisses(before: number) {
        const settled = nextMiss.current;
        while (nextMiss.current < notes.length && notes[nextMiss.current].start < before) {
            if (!hits.current.has(nextMiss.current)) miss(stats.current);
            nextMiss.current++;
        }
        if (nextMiss.current !== settled) updateHud();
    }

    async function submitAttempt() {
        // Read the stats before awaiting, so a replay can't reset them first.
        const attempt = {
            songId,
            songCompleted: true,
            timePlayed: startedAt.current ?? new Date(),
            score: stats.current.score,
            maxCombo: stats.current.maxCombo,
            notesHit: hits.current.size,
            notesMissed: stats.current.missed,
            notesIncorrect: stats.current.incorrect,
        };

        try {
            const result = await saveAttempt(attempt);
            if (typeof result === "string") setError(result);
        } catch {
            setError("Your score could not be saved.");
        }
    }

    function checkNote(pitch: number) {
        const context = audio.current;
        if ((status !== "counting" && status !== "playing") || context?.state !== "running") return;

        const elapsed = context.currentTime - origin.current;
        // Presses during the count-in don't count, apart from a slightly early first note.
        if (elapsed < -HIT_WINDOW) return;

        collectMisses(elapsed - HIT_WINDOW);

        // Notes are ordered by start time. Skip notes too old to match again.
        while (
            firstCandidate.current < notes.length &&
            notes[firstCandidate.current].start < elapsed - HIT_WINDOW
        ) {
            firstCandidate.current++;
        }

        let best = -1;
        let bestDistance = Infinity;

        // Notes already settled as missed can't be hit afterwards.
        for (let i = Math.max(firstCandidate.current, nextMiss.current); i < notes.length; i++) {
            const note = notes[i];
            if (note.start > elapsed + HIT_WINDOW) break;
            if (keys[i] !== pitch || hits.current.has(i)) continue;

            const distance = Math.abs(note.start - elapsed);
            if (distance < bestDistance) {
                best = i;
                bestDistance = distance;
            }
        }

        if (best === -1) {
            wrong(stats.current);
            updateHud();
            setFeedback("Miss · Miss");
            return;
        }

        // Skipped notes break the combo before this hit extends it.
        collectMisses(notes[best].start - CHORD_WINDOW);
        hit(stats.current, bestDistance);

        // Octave doublings can share a key, so one press covers all of them.
        for (let i = firstCandidate.current; i < notes.length; i++) {
            if (notes[i].start > notes[best].start + CHORD_WINDOW) break;
            if (keys[i] === pitch && Math.abs(notes[i].start - notes[best].start) <= CHORD_WINDOW) {
                hits.current.add(i);
            }
        }
        updateHud();
        setFeedback(`${rate(bestDistance)} · ${timing(elapsed - notes[best].start)}`);
    }

    function schedule() {
        const context = audio.current;
        const output = master.current;
        if (!context || !output) return;

        const horizon = context.currentTime - origin.current + LOOKAHEAD;

        while (nextNote.current < notes.length && notes[nextNote.current].start <= horizon) {
            const note = notes[nextNote.current++];
            const sample = nearestSample(note.pitch, samples.current);
            const source = context.createBufferSource();
            source.buffer = sample.buffer;
            source.playbackRate.value = 2 ** ((note.pitch - sample.midi) / 12);

            const gain = context.createGain();
            const from = origin.current + note.start;
            const to = Math.max(from + 0.03, origin.current + note.end);
            const level = 0.5 * Math.min(1, Math.max(0.05, note.velocity / 127));
            const release = Math.max(from + 0.006, to - 0.12);

            gain.gain.setValueAtTime(0, from);
            gain.gain.linearRampToValueAtTime(level, from + 0.005);
            gain.gain.setValueAtTime(level, release);
            gain.gain.linearRampToValueAtTime(0, to);

            source.connect(gain).connect(output);
            source.onended = () => {
                source.disconnect();
                gain.disconnect();
            };
            source.start(from);
            source.stop(to + 0.02);
        }
    }

    function tick() {
        const context = audio.current;
        if (!context) return;

        const elapsed = context.currentTime - origin.current;
        setCount(elapsed < 0 ? Math.min(countIn.beats, Math.ceil(-elapsed / countIn.beatSeconds)) : 0);
        if (elapsed >= 0) setStatus(current => current === "counting" ? "playing" : current);
        collectMisses(elapsed - HIT_WINDOW);

        while (nextChange.current < changes.length && changes[nextChange.current].at <= elapsed) {
            const change = changes[nextChange.current++];
            const count = (active.current.get(change.key) ?? 0) + change.delta;

            if (count > 0) active.current.set(change.key, count);
            else active.current.delete(change.key);

            for (const head of heads.current.get(change.key) ?? []) {
                head.style.color = count > 0 ? HIGHLIGHT : "";
            }
            if (change.system !== undefined) setSystem(change.system);
        }

        // Let a short final note use its full late-hit window.
        const lastStart = notes[notes.length - 1].start;
        if (nextChange.current === changes.length && elapsed >= lastStart + HIT_WINDOW) {
            collectMisses(Infinity);
            void submitAttempt();
            finish();
        } else {
            frame.current = requestAnimationFrame(tick);
        }
    }

    function scheduleClicks(context: AudioContext, output: AudioNode, from: number) {
        for (let beat = 0; beat < countIn.beats; beat++) {
            const at = from + beat * countIn.beatSeconds;
            const click = context.createOscillator();
            const gain = context.createGain();

            click.frequency.value = beat === 0 ? 1500 : 1000; // accent the first beat
            gain.gain.setValueAtTime(0.4, at);
            gain.gain.exponentialRampToValueAtTime(0.001, at + 0.06);

            click.connect(gain).connect(output);
            click.onended = () => {
                click.disconnect();
                gain.disconnect();
            };
            click.start(at);
            click.stop(at + 0.07);
        }
    }

    function runTimers() {
        schedule();
        scheduler.current = window.setInterval(schedule, SCHEDULE_INTERVAL);
        frame.current = requestAnimationFrame(tick);
    }

    async function start() {
        setStatus("loading");
        const context = new AudioContext();
        audio.current = context;
        await context.resume();

        if (!samples.current.length) {
            const loaded = await Promise.all(SAMPLE_MIDI.map(async (midi, i) => {
                const response = await fetch(`/audio/piano/A${i}.mp3`);
                if (!response.ok) throw new Error("Could not load piano audio.");
                const buffer = await context.decodeAudioData(await response.arrayBuffer());
                return { midi, buffer };
            }));
            if (audio.current !== context) return;
            samples.current = loaded;
        }

        if (audio.current !== context) return;
        const output = context.createGain();
        output.gain.value = 0.8;
        output.connect(context.createDynamicsCompressor()).connect(context.destination);
        master.current = output;

        const countStart = context.currentTime + 0.1;
        origin.current = countStart + countIn.beats * countIn.beatSeconds;
        scheduleClicks(context, output, countStart);
        nextNote.current = 0;
        nextChange.current = 0;
        firstCandidate.current = 0;
        hits.current.clear();
        stats.current = newStats();
        nextMiss.current = 0;
        startedAt.current = new Date();
        updateHud();
        setFeedback("");
        setSystem(0);
        setCount(countIn.beats);
        setStatus("counting");
        runTimers();
    }

    // Starts a run from the top.
    async function play() {
        if (starting.current || !notes.length) return;
        starting.current = true;
        setError("");

        try {
            finish();
            await start();
        } catch {
            finish();
            setError("Playback could not continue.");
        } finally {
            starting.current = false;
        }
    }

    // Drops the run without saving it and goes back to the Play screen.
    function restart() {
        finish();
        hits.current.clear();
        stats.current = newStats();
        nextMiss.current = 0;
        updateHud();
        setFeedback("");
        setError("");
        setSystem(0);
    }

    const waiting = status === "idle" || status === "loading";

    return (
        <section
            className={styles.player}
            style={{ "--score-ratio": height } as CSSProperties}
            aria-label="Sheet music player"
        >
            <div className={styles.controls}>
                <button
                    type="button"
                    className={styles.button}
                    onClick={restart}
                    disabled={waiting}
                >
                    Restart
                </button>
                {feedback && <span className={styles.status} role="status">{feedback}</span>}
                {!notes.length && <span className={styles.status}>No playable score for this song.</span>}
                {error && <span className={styles.error} role="alert">{error}</span>}
                <dl className={styles.hud}>
                    <div>
                        <dt>Score</dt>
                        <dd>{hud.score.toLocaleString()}</dd>
                    </div>
                    <div>
                        <dt>Combo</dt>
                        <dd>{hud.combo}×</dd>
                    </div>
                    <div>
                        <dt>Accuracy</dt>
                        <dd>{hud.accuracy}%</dd>
                    </div>
                </dl>
            </div>

            <div className={styles.window} style={{ aspectRatio: String(1 / height) }}>
                <div
                    ref={stack}
                    className={styles.stack}
                    style={{ transform: `translateY(-${scroll}%)` }}
                >
                    {scorePages}
                </div>

                {waiting && (
                    <div className={styles.overlay}>
                        <button
                            type="button"
                            className={`${styles.button} ${styles.playButton}`}
                            onClick={() => void play()}
                            disabled={status === "loading" || !notes.length}
                        >
                            {status === "loading" ? "Loading…" : "Play"}
                        </button>
                    </div>
                )}
                {count > 0 && (
                    <div className={styles.overlay}>
                        <span className={styles.count} role="status">{count}</span>
                    </div>
                )}
            </div>

            <PianoKeyboard onNotePress={checkNote} />
        </section>
    );
}
