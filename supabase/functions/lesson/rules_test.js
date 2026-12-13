import { strict as assert } from "node:assert";
import {
  parseWeek,
  validate,
  cards,
  monday,
  summarize,
  scoreChange,
  report,
  wavMs,
} from "./rules.js";
const week = "2026-12-07",
  base = ["A", "t3", "What did you do yesterday?"];
Deno.test("KST Sunday boundary and questions only", () => {
  assert.equal(monday(Date.parse("2026-12-13T14:59Z")), week);
  assert.equal(monday(Date.parse("2026-12-13T15:00Z")), "2026-12-14");
  const rows = [
    ["class", "type"],
    ["A", "t1", "cat"],
    ["A", "t2", "A cat."],
    base,
    ["B", "t3", "Other?"],
  ];
  assert.deepEqual(parseWeek(rows, "A", week), {
    questions: [{ english: base[2], korean: "" }],
    errors: [],
  });
  assert(!cards(rows).includes("t3"));
  assert(cards(rows).includes("t2"));
  assert.deepEqual(parseWeek([...rows, base], "A", week).errors, [6]);
  assert.equal(
    parseWeek([...rows, ["A", "t3", "Today?", "", "", week]], "A", week)
      .questions[0].english,
    "Today?",
  );
});
const wrong = {
  grammar_level: 2,
  relevance_level: 4,
  detail_level: 3,
  accepted: false,
  grammar_ok: false,
  weakness_tags: ["past_tense"],
  feedback_ko: "과거형을 써 봐요.",
  strength_ko: "장소를 잘 말했어요.",
  next_goal_ko: "어제 한 일을 말해 봐요.",
};
const correct = {
  ...wrong,
  grammar_ok: true,
  accepted: true,
  weakness_tags: [],
  upgrade_ko: "어제 아름다운 공원에 갔어요.",
  upgrade_en: "I went to a beautiful park yesterday.",
};
Deno.test("Grammar guide, upgrade and AI answer rules", () => {
  assert.throws(() => validate({ ...correct, upgrade_en: "" }, false));
  assert.throws(() => validate(wrong, true));
  assert.throws(() =>
    validate({ ...wrong, feedback_ko: "Use the past tense." }, false),
  );
  assert.throws(() =>
    validate({ ...correct, upgrade_ko: "Well done!" }, false),
  );
  assert.throws(() =>
    validate({ ...wrong, example_en: "I ran.", example_ko: "I ran." }, true),
  );
  assert.equal(
    validate(
      { ...wrong, example_en: "I ran.", example_ko: "저는 달렸어요." },
      true,
    ).example_ko,
    "저는 달렸어요.",
  );
  assert.equal(validate(correct, false).upgrade_en, correct.upgrade_en);
  assert.equal(
    validate({ ...wrong, example_en: "I ran." }, false).example_en,
    undefined,
  );
});
Deno.test("Repetition only counts towards time, not answer accuracy", () => {
  const rows = [
    wrong,
    { ...wrong, example_en: "I ran." },
    {},
    wrong,
    { ...correct, example_en: "I walked." },
  ].map((result, i) => ({
    result,
    question_id: i < 3 ? "a" : "b",
    attempt_no: i < 3 ? i + 1 : i - 2,
    duration_ms: 1000,
  }));
  const s = summarize([{ question_id: "a", english: base[2] }], rows, 2);
  assert.deepEqual(s.first, [0, 2]);
  assert.deepEqual(s.second, [1, 2]);
  assert.equal(s.ms, 5000);
  assert.deepEqual(s.fixed.past_tense, ["b"]);
  assert.deepEqual(s.persistent.past_tense, ["a"]);
  assert.equal(s.repeats, 1);
  assert(report("Test", week, s).includes("I ran."));
});
Deno.test("Score rubric, matched pairs and parent report", () => {
  const a = validate(wrong, false),
    b = validate(correct, false);
  assert.deepEqual(a.score, {
    grammar: 20,
    relevance: 40,
    detail: 15,
    total: 75,
  });
  assert.equal(b.score.total, 95);
  assert.throws(() => validate({ ...wrong, detail_level: 8 }, false));
  const entry = (question_id, attempt_no, result) => ({
    question_id,
    attempt_no,
    result,
    duration_ms: 500,
  });
  const rows = [
    entry("a", 1, a),
    entry("a", 2, b),
    entry("a", 3, a),
    entry("b", 1, a),
  ];
  assert.deepEqual(scoreChange(rows).total, {
    first: 75,
    second: 95,
    delta: 20,
  });
  assert.equal(scoreChange(rows).count, 1);
  assert.equal(scoreChange([entry("a", 1, a)]), null);
  assert.equal(
    scoreChange([entry("a", 1, b), entry("a", 2, a)]).total.delta,
    -20,
  );
  assert.equal(
    scoreChange([entry("a", 1, b), entry("a", 2, b)]).total.delta,
    0,
  );
  assert(
    report(
      "학생",
      week,
      summarize(
        [
          { question_id: "a", english: "Where?" },
          { question_id: "b", english: "When?" },
        ],
        rows,
        1,
      ),
    ).includes("20점 올랐어요"),
  );
});
Deno.test("Reject empty or invalid recording", () => {
  assert.throws(() => wavMs(new Uint8Array(44)));
});
