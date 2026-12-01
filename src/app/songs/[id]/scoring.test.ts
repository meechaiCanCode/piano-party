import { hit, miss, newStats, rate, timing, wrong } from "./scoring";

describe("hit", () => {
    test.each([
        [0.01, 100],
        [0.04, 50],
        [0.06, 25],
        [0.12, 10],
    ])("a press %ss off scores %i", (distance, points) => {
        const stats = newStats();
        hit(stats, distance);
        expect(stats.score).toBe(points);
    });

    test("the 10th hit in a row is doubled", () => {
        const stats = newStats();
        for (let i = 0; i < 10; i++) hit(stats, 0);
        expect(stats.score).toBe(9 * 100 + 200);
    });

    test("the multiplier stops at 4", () => {
        const stats = { ...newStats(), combo: 100 };
        hit(stats, 0);
        expect(stats.score).toBe(400);
    });
});

describe("feedback", () => {
    test.each([
        [0.01, "Perfect"],
        [0.04, "Great"],
        [0.06, "Good"],
        [0.12, "Bad"],
    ])("rates a press %ss off as %s", (distance, rating) => {
        expect(rate(distance)).toBe(rating);
    });

    test.each([
        [-0.1, "Early"],
        [0.1, "Late"],
        [-0.01, "Perfect"],
    ])("describes an offset of %ss as %s", (offset, label) => {
        expect(timing(offset)).toBe(label);
    });
});

describe("miss", () => {
    test("breaks the combo without counting a wrong press", () => {
        const stats = newStats();
        hit(stats, 0);
        miss(stats);
        expect(stats).toMatchObject({ combo: 0, maxCombo: 1, missed: 1, incorrect: 0 });
    });
});

describe("wrong", () => {
    test("takes points and breaks the combo", () => {
        const stats = newStats();
        hit(stats, 0);
        wrong(stats);
        expect(stats).toMatchObject({ score: 75, combo: 0, incorrect: 1, missed: 0 });
    });

    test("never makes the score negative", () => {
        const stats = newStats();
        wrong(stats);
        expect(stats.score).toBe(0);
    });
});
