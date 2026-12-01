// Random sheet music for the background. Server component so the notes reroll every page load.
// Font is a cut down Bravura (see fonts/OFL.txt). Had to rename it (i dont want to be sued for violating the license).
import localFont from "next/font/local";
import styles from "./staffBackground.module.css";

// 1em = one whole staff, and every glyph sits on its baseline so y is just the line/space.
const music = localFont({
  src: "./fonts/piano-party-music.woff",
  display: "block", // otherwise you get boxes until the font loads
  adjustFontFallback: false,
});

// Sizes in px
const SPACE = 18; // between staff lines
const FONT_SIZE = SPACE * 4;
const FIRST_STAFF_TOP = 80; // below the navbar
const STAFF_SPACING = 200;
const STAFF_COUNT = 6;
const WIDTH = 2400;
const BEATS_PER_MEASURE = 4;
const BEAT_WIDTH = 100;
const MEASURE_PAD = 44; // bar line to first note
const MEASURE_WIDTH = MEASURE_PAD + BEATS_PER_MEASURE * BEAT_WIDTH;

// Spacing for stuff next to notes, based on the font
const ACCIDENTAL_OFFSET = FONT_SIZE * 0.32;
const DOT_OFFSET = FONT_SIZE * 0.42;
const WHOLE_REST_HALF_WIDTH = FONT_SIZE * 0.14;

// Odds
const WHOLE_REST_CHANCE = 0.12;
const REST_CHANCE = 0.15;
const ACCIDENTAL_CHANCE = 0.04;

// Duplicates = more likely
const DURATIONS = [1, 1, 1, 2, 2, 2, 3, 3, 4, 4];
const MOVES = [-1, -1, -1, 1, 1, 1, -2, 2, 0, -3, 3, -4, 4]; // mostly small steps, sometimes a jump

// Steps: 0 is the top line, 8 is the bottom, odd numbers are spaces
const TOP_LINE = 0;
const SECOND_LINE = 2;
const MIDDLE_LINE = 4;
const BOTTOM_LINE = 8;
const STAFF_LINES = [0, 2, 4, 6, 8];

const GLYPH = {
  whole: "",
  halfUp: "",
  halfDown: "",
  quarterUp: "",
  quarterDown: "",
  dot: "",
  restWhole: "",
  restHalf: "",
  restQuarter: "",
  flat: "",
  natural: "",
  sharp: "",
} as const;

const ACCIDENTALS = [GLYPH.sharp, GLYPH.flat, GLYPH.natural];
const RESTS: Record<number, string> = {
  1: GLYPH.restQuarter,
  2: GLYPH.restHalf,
};

type Glyph = { x: number; step: number; char: string };
type Staff = { top: number; glyphs: Glyph[]; barLines: number[] };

const chance = (odds: number) => Math.random() < odds;
const random = <T,>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)];
const stepY = (staffTop: number, step: number) => staffTop + step * (SPACE / 2);

function nextStep(step: number): number {
  const next = step + random(MOVES);
  // Bounce back if it goes off the staff
  if (next < TOP_LINE) return -next;
  if (next > BOTTOM_LINE) return 2 * BOTTOM_LINE - next;
  return next;
}

/** Picks note lengths that add up to one measure, e.g. [1, 1, 2]. */
function measureRhythm(): number[] {
  const rhythm: number[] = [];
  let beatsLeft = BEATS_PER_MEASURE;
  while (beatsLeft > 0) {
    const beats = random(DURATIONS.filter((d) => d <= beatsLeft));
    rhythm.push(beats);
    beatsLeft -= beats;
  }
  return rhythm;
}

function noteGlyph(beats: number, step: number): string {
  const stemUp = step > MIDDLE_LINE;
  if (beats === 4) return GLYPH.whole;
  if (beats >= 2) return stemUp ? GLYPH.halfUp : GLYPH.halfDown;
  return stemUp ? GLYPH.quarterUp : GLYPH.quarterDown;
}

/** Makes one measure at x. Also returns the last note so the next measure picks up from there. */
function makeMeasure(
  x: number,
  step: number,
): { glyphs: Glyph[]; step: number } {
  if (chance(WHOLE_REST_CHANCE)) {
    const restX = x + MEASURE_WIDTH / 2 - WHOLE_REST_HALF_WIDTH;
    return {
      glyphs: [{ x: restX, step: SECOND_LINE, char: GLYPH.restWhole }],
      step,
    };
  }

  const glyphs: Glyph[] = [];
  let beat = 0;
  for (const beats of measureRhythm()) {
    const noteX = x + MEASURE_PAD + beat * BEAT_WIDTH;
    beat += beats;

    const rest = RESTS[beats];
    if (rest && chance(REST_CHANCE)) {
      glyphs.push({ x: noteX, step: MIDDLE_LINE, char: rest });
      continue;
    }

    step = nextStep(step);
    if (chance(ACCIDENTAL_CHANCE)) {
      glyphs.push({
        x: noteX - ACCIDENTAL_OFFSET,
        step,
        char: random(ACCIDENTALS),
      });
    }
    glyphs.push({ x: noteX, step, char: noteGlyph(beats, step) });
    if (beats === 3) {
      const dotStep = step % 2 === 0 ? step - 1 : step; // dots go in spaces, not on lines
      glyphs.push({ x: noteX + DOT_OFFSET, step: dotStep, char: GLYPH.dot });
    }
  }
  return { glyphs, step };
}

/** Builds a staff starting at index num */
function makeStaff(index: number): Staff {
  const glyphs: Glyph[] = [];
  const barLines: number[] = [];
  let step = 2 + Math.floor(Math.random() * 5); // start near the middle

  for (let x = 0; x + MEASURE_WIDTH <= WIDTH; x += MEASURE_WIDTH) {
    const measure = makeMeasure(x, step);
    glyphs.push(...measure.glyphs);
    step = measure.step;
    barLines.push(x + MEASURE_WIDTH);
  }

  return { top: FIRST_STAFF_TOP + index * STAFF_SPACING, glyphs, barLines };
}

export function StaffBackground() {
  // Array of staves
  const staves = Array.from({ length: STAFF_COUNT }, (_, i) => makeStaff(i));
  // Draws lines, bars, then glyphs from staves
  return (
    <div className={styles.bg} aria-hidden="true">
      <svg
        width="100%"
        height="100%"
        className={`${music.className} ${styles.music}`}
        fontSize={FONT_SIZE}
      >
        {staves.map(({ top, glyphs, barLines }, s) => (
          <g key={s}>
            {STAFF_LINES.map((line) => (
              <line
                key={`line${line}`}
                x1="0"
                x2="100%"
                y1={stepY(top, line)}
                y2={stepY(top, line)}
                className={styles.line}
              />
            ))}
            {barLines.map((x) => (
              <line
                key={`bar${x}`}
                x1={x}
                x2={x}
                y1={stepY(top, TOP_LINE)}
                y2={stepY(top, BOTTOM_LINE)}
                className={styles.line}
              />
            ))}
            {glyphs.map((g, i) => (
              <text
                key={i}
                x={g.x}
                y={stepY(top, g.step)}
                className={styles.glyph}
              >
                {g.char}
              </text>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}
