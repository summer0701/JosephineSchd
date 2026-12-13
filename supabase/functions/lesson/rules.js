export function monday(now = Date.now()) {
  const d = new Date(now + 9 * 3600000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function cards(rows) {
  return rows
    .filter(
      (r, i) =>
        ["t1", "t2"].includes(r[1]?.trim()) ||
        (!i && ["type", "유형"].includes(r[1]?.trim().toLowerCase())),
    )
    .map((r) =>
      Array.from(
        { length: 5 },
        (_, i) => '"' + String(r[i] || "").replaceAll('"', '""') + '"',
      ).join(","),
    )
    .join("\n");
}
export function parseWeek(rows, cls, week) {
  const errors = [],
    items = [];
  rows.forEach((r, i) => {
    const [c, t, english, korean, , date] = Array.from({ length: 6 }, (_, j) =>
      String(r[j] ?? "").trim(),
    );
    if (t !== "t3" || (c && c !== cls)) return;
    if (
      date &&
      (!/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        monday(Date.parse(date)) !== date)
    ) {
      errors.push(i + 1);
      return;
    }
    if (date && date !== week) return;
    if (!c || !english || [english, korean].some((x) => x.length > 300)) {
      errors.push(i + 1);
      return;
    }
    items.push({ english, korean, date, line: i + 1 });
  });
  const chosen = items.some((x) => x.date)
      ? items.filter((x) => x.date)
      : items,
    seen = new Set();
  const questions = chosen.map(({ english, korean, line }) => {
    const key = english.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) errors.push(line);
    seen.add(key);
    return { english, korean };
  });
  return { errors, questions };
}
export const tags = {
  past_tense: "과거형",
  agreement: "주어와 동사의 일치",
  word_order: "어순",
  article: "관사",
  preposition: "전치사",
  vocabulary: "낱말 선택",
  incomplete: "완전한 문장",
  off_topic: "질문에 맞는 대답",
};
export function validate(r, second) {
  if (
    typeof r?.accepted !== "boolean" ||
    !Array.isArray(r.weakness_tags) ||
    r.weakness_tags.some((x) => !Object.hasOwn(tags, x)) ||
    (r.accepted && r.weakness_tags.length)
  )
    throw Error();
  if (typeof r.grammar_ok !== "boolean" || (r.accepted && !r.grammar_ok))
    throw Error();
  const out = {
    score: scoreAnswer(r),
    accepted: r.accepted,
    grammar_ok: r.grammar_ok,
    weakness_tags: [...new Set(r.weakness_tags)],
  };
  for (const k of [
    r.grammar_ok ? "upgrade_en" : null,
    second ? "example_en" : null,
  ].filter(Boolean)) {
    if (typeof r[k] !== "string" || !/[a-z]/i.test(r[k]) || r[k].length > 240)
      throw Error();
    out[k] = r[k];
  }
  for (const k of [
    "strength_ko",
    "feedback_ko",
    "next_goal_ko",
    r.grammar_ok ? "upgrade_ko" : null,
    second ? "example_ko" : null,
  ].filter(Boolean)) {
    const v = r[k];
    if (
      typeof v !== "string" ||
      (v.match(/[가-힣]/g) || []).length < 2 ||
      /(?:[A-Za-z']+\s+){3}[A-Za-z']+/.test(v) ||
      v.length > 160
    )
      throw Error();
    out[k] = v;
  }
  return out;
}
export function scoreAnswer(r) {
  const levels = [r.grammar_level, r.relevance_level, r.detail_level];
  if (!levels.every((n) => Number.isInteger(n) && n >= 0 && n <= 4))
    throw Error("Invalid rubric");
  const grammar = r.grammar_ok ? 40 : Math.min(r.grammar_level, 3) * 10;
  const relevance = r.relevance_level * 10;
  const detail = r.detail_level * 5;
  return { grammar, relevance, detail, total: grammar + relevance + detail };
}
export function scoreChange(attempts) {
  const byQuestion = new Map();
  for (const a of attempts) {
    if (
      ![1, 2].includes(a.attempt_no) ||
      !Number.isFinite(a.result?.score?.total)
    )
      continue;
    const pair = byQuestion.get(a.question_id) ?? {};
    pair[a.attempt_no] = a.result.score;
    byQuestion.set(a.question_id, pair);
  }
  const pairs = [...byQuestion.values()].filter((p) => p[1] && p[2]);
  if (!pairs.length) return null;
  const avg = (i, k) =>
    Math.round(pairs.reduce((s, p) => s + p[i][k], 0) / pairs.length);
  const metrics = {};
  for (const k of ["total", "grammar", "relevance", "detail"]) {
    const first = avg(1, k),
      second = avg(2, k);
    metrics[k] = { first, second, delta: second - first };
  }
  return { count: pairs.length, ...metrics };
}
export function summarize(questions, attempts, done) {
  const first = attempts.filter((x) => x.attempt_no === 1),
    second = attempts.filter((x) => x.attempt_no === 2);
  const stats = (rows) => [
    rows.filter((x) => x.result.accepted).length,
    rows.length,
  ];
  const fixed = {},
    persistent = {},
    weak = {};
  function add(map, key, id) {
    (map[key] ??= []).push(id);
  }
  for (const b of second) {
    const a = first.find((x) => x.question_id === b.question_id);
    if (!a) continue;
    const A = a.result.weakness_tags,
      B = b.result.weakness_tags;
    for (const tag of A)
      add(B.includes(tag) ? persistent : fixed, tag, b.question_id);
    for (const tag of B) add(weak, tag, b.question_id);
  }
  const top = (map) =>
    Object.keys(map).sort((a, b) => map[b].length - map[a].length)[0];
  const focus = top(persistent) || top(weak),
    good = top(fixed);
  const sample =
    questions.find((q) => weak[focus]?.includes(q.question_id)) ||
    questions.find((q) => second.some((x) => x.question_id === q.question_id));
  const model = second.find(
    (x) => x.question_id === sample?.question_id,
  )?.result;
  const example = model?.example_en;
  const strength = good
    ? tags[good] + " 표현을 스스로 고쳤어요."
    : attempts.filter((x) => x.attempt_no !== 3).at(-1)?.result.strength_ko ||
      "";
  const goal = focus
    ? tags[focus] + " 표현을 한 번 더 연습해 봐요."
    : attempts.filter((x) => x.attempt_no !== 3).at(-1)?.result.next_goal_ko ||
      "";
  const scores = scoreChange(attempts);
  const change = scores?.total;
  const comparison = change
    ? "같은 " +
      scores.count +
      "문제의 평균 점수가 " +
      change.first +
      "점에서 " +
      change.second +
      "점으로 " +
      (change.delta > 0
        ? change.delta + "점 올랐어요."
        : change.delta < 0
          ? -change.delta + "점 낮아졌어요."
          : "유지됐어요.")
    : "";
  return {
    scores,
    total: questions.length,
    done,
    first: stats(first),
    second: stats(second),
    ms: attempts.reduce((n, a) => n + a.duration_ms, 0),
    fixed,
    persistent,
    weak,
    strength,
    goal,
    feedback: [comparison, strength, goal].filter(Boolean).join(" "),
    repeats: attempts.filter((x) => x.attempt_no === 3).length,
    example: example
      ? [
          "“" + sample.english + "”",
          "“" +
            example +
            "”" +
            (model.example_ko ? " (" + model.example_ko + ")" : ""),
        ].join(" → ")
      : "",
  };
}
export function report(name, week, s) {
  const intro =
    name + " 학생의 주간 영어회화 소식입니다. (" + week + " 시작)\n";
  if (!s.total) return intro + "이번 주에는 배정된 영어회화 과제가 없습니다.";
  if (!s.first[1])
    return (
      intro + "아직 제출된 답변이 없어요. 이번 주 질문을 함께 들어 주세요."
    );
  return (
    intro +
    "이번 주 " +
    s.total +
    "문제 중 " +
    s.done +
    "문제를 마쳤어요. 첫 답변은 " +
    s.first.join("/") +
    "문제" +
    (s.second[1] ? ", 두 번째 답변은 " + s.second.join("/") + "문제" : "") +
    "에서 알맞게 답했어요.\n" +
    s.feedback +
    (s.example ? "\n집에서 이렇게 대화해 보세요.\n" + s.example : "")
  );
}
export function wavMs(data) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const size = data.length - 44;
  if (
    size <= 0 ||
    size > 960000 ||
    size % 2 ||
    v.getUint32(0) !== 0x52494646 ||
    v.getUint32(8) !== 0x57415645 ||
    v.getUint32(12) !== 0x666d7420 ||
    v.getUint32(16, true) !== 16 ||
    v.getUint16(20, true) !== 1 ||
    v.getUint16(22, true) !== 1 ||
    v.getUint32(24, true) !== 16000 ||
    v.getUint16(34, true) !== 16 ||
    v.getUint32(36) !== 0x64617461 ||
    v.getUint32(40, true) !== size ||
    v.getUint32(4, true) !== size + 36
  )
    throw Error();
  let energy = 0;
  for (let i = 44; i < data.length; i += 2) energy += v.getInt16(i, true) ** 2;
  if (energy / (size / 2) < 2500) throw Error();
  return Math.ceil(size / 32);
}
