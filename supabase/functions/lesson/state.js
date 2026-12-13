import {
  db,
  ensure,
  hash,
  sheet,
  transcribe,
  evaluate,
  audio,
  Notice,
} from "./services.js";
import { parseWeek, summarize, scoreChange } from "./rules.js";

export async function latest(sql, c, w) {
  const [row] =
    await sql`select * from apps.conversation_assignments where class_id=${c} and week_start=${w} order by version desc limit 1`;
  return row;
}
export async function sync(c, w) {
  let rows;
  try {
    rows = await sheet();
  } catch {
    throw new Notice(
      "시트를 읽을 수 없어요. 공유 및 서버 설정을 확인해 주세요.",
    );
  }
  const { questions, errors } = parseWeek(rows, c, w);
  ensure(
    !errors.length,
    "시트 오류 행 " +
      errors.join(", ") +
      " · 질문 중복, 날짜와 필수 칸을 확인해 주세요.",
  );
  const key = await hash(questions);
  return db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(hashtext(${c + w}))`;
    let a = await latest(sql, c, w);
    if (a?.source_hash !== key) {
      const version = (a?.version || 0) + 1;
      [a] =
        await sql`insert into apps.conversation_assignments(class_id,week_start,version,source_hash) values(${c},${w},${version},${key}) returning *`;
      if (questions.length) {
        const list = await Promise.all(
          questions.map(async (q, i) => ({
            ...q,
            assignment_id: a.id,
            sort_order: i,
            question_id: await hash([c, w, q.english.toLowerCase()]),
          })),
        );
        await sql`insert into apps.conversation_questions ${sql(list)}`;
      }
      await sql`update apps.weekly_parent_reports set status='stale' where week_start=${w} and student_id in(select student_id from apps.student_memberships where class_id=${c}) and not exists(select 1 from apps.lesson_enrollments e where e.week_start=${w} and e.student_id=weekly_parent_reports.student_id)`;
    }
    return { id: a.id, total: questions.length, version: a.version };
  });
}
export async function enrollment(s, w, start) {
  const [current] =
    await db`select assignment_id from apps.lesson_enrollments where student_id=${s.student_id} and week_start=${w}`;
  if (current || !start) return current?.assignment_id;
  try {
    await sync(s.class_id, w);
  } catch {
    if (!(await latest(db, s.class_id, w)))
      throw new Notice("이번 주 자료를 준비 중이에요.");
  }
  const a = await latest(db, s.class_id, w);
  const [item] =
    await db`insert into apps.lesson_enrollments(student_id,week_start,assignment_id) select ${s.student_id},${w},${a.id} where exists(select 1 from apps.conversation_questions where assignment_id=${a.id}) on conflict(student_id,week_start) do update set week_start=excluded.week_start returning assignment_id`;
  return item?.assignment_id;
}
export async function load(sql, id, a) {
  if (!a) return { questions: [], attempts: [], done: [] };
  const questions =
    await sql`select * from apps.conversation_questions where assignment_id=${a} order by sort_order`;
  const attempts =
    await sql`select question_id,attempt_no,transcript,duration_ms,result from apps.conversation_attempts where student_id=${id} and assignment_id=${a} and status='done' order by updated_at,attempt_no`;
  const done =
    await sql`select question_id, coins from apps.conversation_progress where student_id=${id} and assignment_id=${a}`;
  return {
    questions,
    attempts,
    rewards: Object.fromEntries(done.map((x) => [x.question_id, x.coins])),
    done: done.map((x) => x.question_id),
  };
}
async function update(sql, id, a, w) {
  const { questions, attempts, done } = await load(sql, id, a);
  const summary = summarize(questions, attempts, done.length);
  await sql`insert into apps.student_assignment_analysis(student_id,assignment_id,summary) values(${id},${a},${sql.json(summary)}) on conflict(student_id,assignment_id) do update set summary=excluded.summary,updated_at=now()`;
  await sql`update apps.weekly_parent_reports set status='stale',updated_at=now() where student_id=${id} and week_start=${w}`;
}
function needsRepeat(prior) {
  return prior.length === 2 && prior.every((x) => !x.result.accepted);
}
function example(prior) {
  return prior.find((x) => x.attempt_no === 2)?.result.example_en;
}
function bestScore(prior) {
  return Math.max(
    0,
    ...prior.slice(0, 2).map((a) => a.result.score?.total ?? 0),
  );
}
const passingScore = 90;
export function reward(prior, repeat) {
  const best = bestScore(prior);
  return 2 + (best >= passingScore ? 2 : best >= 80 ? 1 : 0) + Number(repeat);
}
async function complete(sql, id, a, k, prior, repeat) {
  await sql`insert into apps.conversation_progress(student_id,assignment_id,question_id,coins) values(${id},${a},${k},${reward(prior, repeat)}) on conflict do nothing`;
}
async function attempt(s, a, w, q, prior, b, emit) {
  const id = s.student_id,
    k = q.question_id,
    n = prior.length + 1;
  ensure(
    (n <= 2 || needsRepeat(prior)) && n === b.number && b.request,
    "이미 처리된 답변이에요. 다시 열어 주세요.",
  );
  const [locked] =
    await db`insert into apps.conversation_attempts as old(student_id,assignment_id,question_id,attempt_no,request_id,status) values(${id},${a},${k},${n},${b.request},'working')
 on conflict(student_id,assignment_id,question_id,attempt_no) do update set request_id=excluded.request_id,status='working',updated_at=now() where old.status='pending' or (old.status='working' and old.updated_at<now()-interval '90 seconds') returning transcript`;
  ensure(locked, "답변을 처리하고 있어요. 잠시 후 다시 열어 주세요.");
  let transcript = locked.transcript;
  let saving = false;
  try {
    if (!transcript) {
      const { text, ms } = await transcribe(b.wav, emit);
      emit?.({ type: "saving_transcript" });
      try {
        const rows = await db`update apps.conversation_attempts set transcript=${text},duration_ms=${ms} where request_id=${b.request} returning request_id`;
        ensure(rows.length);
      } catch {
        throw new Notice("인식한 문장을 저장하지 못했어요. 녹음을 다시 보내 주세요.");
      }
      transcript = text;
    }
    emit?.({ type: "transcript", text: transcript });
    const result =
      n === 3
        ? {
            strength_ko: "따라 말하기를 마쳤어요!",
            feedback_ko: "모범답안과 내 말을 비교해 보세요.",
            weakness_tags: [],
            next_goal_ko: prior[1].result.next_goal_ko,
          }
        : await evaluate(q, s, prior[0]?.transcript, transcript, emit);
    if (
      n === 2 &&
      prior[0].result.score &&
      prior[0].transcript === transcript
    ) {
      result.score = prior[0].result.score;
    }
    if (n === 2 && !prior[0].result.grammar_ok && result.grammar_ok) {
      result.strength_ko =
        "두 번째에는 문법을 바르게 고쳤어요! " + result.strength_ko;
    }
    saving = true;
    emit?.({ type: "saving" });
    await db.begin(async (sql) => {
      const rows =
        await sql`update apps.conversation_attempts set result=${sql.json(result)},status='done',updated_at=now() where request_id=${b.request} returning request_id`;
      ensure(rows.length);
      if (n === 3) await complete(sql, id, a, k, prior, true);
      else if (result.score?.total >= passingScore)
        await complete(sql, id, a, k, [...prior, { attempt_no: n, result }], false);
      await update(sql, id, a, w);
    });
    emit?.({ type: "saved" });
  } catch (e) {
    await db`update apps.conversation_attempts set status='pending' where request_id=${b.request} and status='working'`;
    if (!transcript) {
      if (e instanceof Notice) throw e;
      throw new Notice("음성 인식을 준비하는 중 문제가 생겼어요. 녹음을 다시 보내 주세요.");
    }
    const reason = saving
      ? "점수와 피드백을 저장하지 못했어요."
      : e instanceof Notice
        ? e.message
        : "피드백 결과를 처리하는 중 문제가 생겼어요.";
    throw new Notice(`${reason} 답변을 보관했어요. 피드백을 다시 받아 주세요.`);
  }
}
export async function student(s, w, b, emit) {
  const id = s.student_id;
  let a = await enrollment(s, w, b.action === "start");
  if (!a && b.action === "stats") a = (await latest(db, s.class_id, w))?.id;
  const { questions, attempts, done, rewards = {} } = await load(db, id, a);
  const coins = Object.values(rewards).reduce((a, b) => a + b, 0);
  if (b.action === "stats") {
    const summary = summarize(questions, attempts, done.length);
    delete summary.example;
    const [wallet] =
      await db`select coalesce(sum(coins),0)::int balance from apps.conversation_progress where student_id=${id}`;
    summary.balance = wallet.balance;
    summary.coins = coins;
    return { summary, name: s.name };
  }
  if (!a && b.action === "start")
    return { questions: [], done: [], attempts: [] };
  ensure(a);
  const q = questions.find((x) => x.question_id === b.key);
  if (b.action !== "start") {
    ensure(q && b.assignment === a);
    const prior = attempts.filter((x) => x.question_id === b.key);
    if (b.action === "audio") {
      ensure(!b.answer || prior.length >= 2);
      return { mp3: await audio(b.answer ? example(prior) : q.english) };
    }
    ensure(q.sort_order <= done.length);
    if (b.action === "attempt") {
      if (!prior.some((x) => x.attempt_no === b.number)) {
        if (!done.includes(b.key) && bestScore(prior) >= passingScore)
          return student(s, w, { action: "start" });
        ensure(!done.includes(b.key), "이미 마친 문제예요. 다음 문제로 넘어가 주세요.");
        await attempt(s, a, w, q, prior, b, emit);
      }
    } else if (b.action === "reveal") {
      ensure(prior.length === 2);
      if (!needsRepeat(prior) && !done.includes(b.key))
        await db.begin(async (sql) => {
          await complete(sql, id, a, b.key, prior, false);
          await update(sql, id, a, w);
        });
    } else throw new Notice("잘못된 요청입니다.");
    return student(s, w, { action: "start" });
  }
  // A high score saved before automatic completion still counts on resume.
  const current = questions[done.length];
  if (current) {
    const prior = attempts.filter((x) => x.question_id === current.question_id);
    if (bestScore(prior) >= passingScore) {
      await db.begin(async (sql) => {
        await complete(sql, id, a, current.question_id, prior, false);
        await update(sql, id, a, w);
      });
      return student(s, w, { action: "start" });
    }
  }
  const pending =
    await db`select question_id from apps.conversation_attempts where student_id=${id} and assignment_id=${a} and status!='done' and transcript is not null`;
  return {
    assignment: a,
    rewards,
    coins,
    scores: scoreChange(attempts),
    questions: questions.map(({ question_id, english, korean }) => {
      const prior = attempts.filter((x) => x.question_id === question_id);
      const passed = bestScore(prior) >= passingScore;
      return {
        key: question_id,
        english,
        korean,
        answer: example(prior),
        meaning: prior.find((x) => x.attempt_no === 2)?.result.example_ko,
        passed,
        repeat: !passed && needsRepeat(prior),
        pending: pending.some((x) => x.question_id === question_id),
      };
    }),
    attempts,
    done,
  };
}
