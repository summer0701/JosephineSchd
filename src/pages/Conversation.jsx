import React, { useEffect, useRef, useState } from "react";
import RecordingPlayer from "../components/RecordingPlayer";
import { AnswerScore, ScoreSummary } from "../components/AnswerScore";
import { Link, useNavigate } from "react-router-dom";
import {
  api,
  submitAttempt,
  encodeRecording,
  withDeadline,
  logged,
  studentClass,
  name,
  week,
  period,
} from "../utils/lesson";
import { clearLoginSession } from "../utils/loginSession";
import { fetchStudentCoin } from "../components/Navigation";
import { createConversationSounds } from "../utils/conversationSounds";

export function Art({ n = 0 }) {
  return (
    <i
      aria-hidden="true"
      className={"lesson-art art" + n}
      style={{
        backgroundImage: "url(" + process.env.PUBLIC_URL + "/lesson.png)",
      }}
    />
  );
}
export function Weeks({ value, change }) {
  return (
    <select
      aria-label="주차"
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      {Array.from({ length: 53 }, (_, i) => (
        <option key={i} value={week(-i)}>
          {i ? week(-i) + " 주" : "이번 주"}
        </option>
      ))}
    </select>
  );
}
function Connect() {
  const nav = useNavigate();
  return (
    <section className="paper center">
      <h2>기존 아이디와 비밀번호로 다시 로그인해 주세요.</h2>
      <button
        className="primary"
        onClick={() => {
          clearLoginSession();
          nav("/", { replace: true });
        }}
      >
        로그인하러 가기
      </button>
    </section>
  );
}
function useSummary(w) {
  const [data, set] = useState();
  useEffect(() => {
    let alive = true;
    set(null);
    if (logged())
      api("stats", { week: w })
        .then((r) => alive && set(r.summary))
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [w]);
  return data;
}
function Header({ title, children }) {
  return (
    <header className="lesson-head">
      <Link to="/home" aria-label="숙제 선택">
        ‹
      </Link>
      <h1>{title}</h1>
      {children}
    </header>
  );
}
export function Homework() {
  const nav = useNavigate(),
    s = useSummary(week());
  const [flash, setFlash] = useState(null);
  useEffect(() => {
    fetchStudentCoin(name(), studentClass())
      .then(setFlash)
      .catch(() => setFlash(null));
  }, []);
  return (
    <main className="lesson">
      <div className="lesson-wrap">
        <header className="lesson-head">
          <h1>
            <span className="brand-book">✦</span> 조세핀의 다락방
          </h1>
          <details>
            <summary>{name()} 님 ﹀</summary>
            <div>
              <Link to="/demo-lecture">데모 강의</Link>
              <Link to="/admin">선생님</Link>
              <button
                onClick={() => {
                  clearLoginSession();
                  nav("/");
                }}
              >
                로그아웃
              </button>
            </div>
          </details>
        </header>
        <section className="welcome">
          <Art />
          <div>
            <h2>이번 주 영어 숙제</h2>
            <p>
              카드로 익히고,
              <br />
              영어로 말해 봐요!
            </p>
          </div>
        </section>
        <section className="paper week-strip">
          <div>
            <b>이번 주</b>
            <small>{period(week())}</small>
          </div>
          <div>
            <b>
              {s?.total
                ? "회화 " + s.done + " / " + s.total + "문제"
                : "오늘의 학습"}
            </b>
            {s?.total ? (
              <progress max={s.total} value={s.done} />
            ) : (
              <small>숙제를 선택해 주세요</small>
            )}
          </div>
        </section>
        {s && (
          <Link className="paper coin-win" to="/growth-stats">
            {flash != null && s.balance != null && (
              <>
                <strong>🪙 내 코인 {flash + s.balance}개</strong>
                <p>
                  플래시카드 {flash}코인 + 영어회화 {s.balance}코인
                </p>
              </>
            )}
            이번 주 영어회화 +{s.coins ?? 0}코인 · 학습 기록 ›
          </Link>
        )}
        {[
          ["flashcards", "플래시카드 숙제", "단어를 외우고 퀴즈로 확인해요."],
          ["conversation", "영어회화 숙제", "AI와 대화하며 말하기를 연습해요."],
          ["growth-stats", "학습 기록", "숙제와 실력 변화를 확인해요."],
        ].map(([path, title, desc], i) => (
          <Link key={path} to={"/" + path} className={"path path" + i}>
            <Art n={i + 1} />
            <div>
              <h2>{title}</h2>
              <p>{desc}</p>
            </div>
            <span>›</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
function WeeklyCoins({ records, w, s }) {
  const from = Date.parse(w);
  const cards = records?.filter((row) => {
    const parts = row.savedAt.match(/\d+/g);
    if (!parts || parts.length < 3) return false;
    const [year, month, day] = parts.map(Number);
    const t = Date.UTC(year, month - 1, day);
    return t >= from && t < from + 604800000;
  });
  const flash = cards?.reduce((n, r) => n + r.earnedXp, 0);
  const talk = s?.coins;
  return (
    <section className="paper coin-week">
      <small>{period(w)} · 모은 코인</small>
      <h2>
        🪙{" "}
        {flash != null && talk != null ? flash + talk + "코인" : "과목별 코인"}
      </h2>
      <div>
        <span>플래시카드</span>
        <b>{flash == null ? "확인 중" : flash + "코인"}</b>
      </div>
      <div>
        <span>영어회화</span>
        <b>{talk == null ? "연결 확인" : talk + "코인"}</b>
      </div>
      {s?.done > 0 && (
        <p>
          회화 {s.done}문제 완료로 {2 * s.done}코인 · 점수 보너스{" "}
          {talk - 2 * s.done - s.repeats}코인 · 따라 말하기 {s.repeats}코인
        </p>
      )}
    </section>
  );
}
export function LessonStats({ records }) {
  const [w, set] = useState(week()),
    s = useSummary(w);
  return (
    <div className="lesson lesson-inline">
      <Header title="주간 학습 기록">
        <Weeks value={w} change={set} />
      </Header>
      <WeeklyCoins records={records} w={w} s={s} />
      <div className="paper">
        <h2>영어회화 기록</h2>
        {!s ? (
          <Link to="/conversation">회화 숙제 열기 ›</Link>
        ) : !s.total ? (
          "배정된 회화 숙제가 없어요."
        ) : (
          <>
            <b>
              완료 {s.done} / {s.total}문제 · 말하기 {Math.round(s.ms / 1000)}초
            </b>
            {[s.first, s.second].map(([ok, n], i) => (
              <p key={i}>
                {i + 1}차 정확도　
                {n
                  ? Math.round((ok * 100) / n) + "% (" + ok + "/" + n + ")"
                  : "기록 없음"}
              </p>
            ))}
            <ScoreSummary scores={s.scores} />
            <p>{s.strength}</p>
            {s.goal && <p>다음 목표　{s.goal}</p>}
          </>
        )}
      </div>
    </div>
  );
}
const submissionProgress = {
  received: "서버가 답변을 받아 처리 준비 중이에요",
  recognizing: "음성 인식 서버가 영어 문장을 확인하고 있어요",
  saving_transcript: "인식한 영어 문장을 저장하고 있어요",
};

function FeedbackProgress({ type, repeat }) {
  const [step, message] = {
    transcript: [2, repeat ? "따라 말한 내용을 확인하고 있어요" : "문법과 표현을 살펴보고 있어요"],
    feedback: [2, "피드백을 작성하고 있어요"],
    saving: [3, repeat ? "따라 말하기 기록을 저장하고 있어요" : "점수와 피드백을 저장하고 있어요"],
    saved: [4, "결과를 불러오고 있어요"],
  }[type] || [2, "답변을 확인하고 있어요"];
  return (
    <small className="feedback-progress" role="status" aria-atomic="true">
      <span>✦ AI {step}/4</span>
      {message}
      <span className="thinking-dots" aria-hidden="true"><i /><i /><i /></span>
    </small>
  );
}

export function Conversation() {
  const [sounds] = useState(createConversationSounds);
  const [soundOn, setSoundOn] = useState(sounds.enabled);
  const [auth, setAuth] = useState(logged()),
    [data, set] = useState(),
    [idx, move] = useState(0),
    [msg, say] = useState(""),
    [busy, wait] = useState(""),
    [live, setLive] = useState(null),
    [retryClip, setRetryClip] = useState(null),
    [record, rec] = useState(false),
    [hint, show] = useState(false),
    [clip, save] = useState(""),
    [finish, end] = useState(false),
    [revealed, reveal] = useState(false);
  const latestAnswer = useRef(),
    player = useRef(),
    mic = useRef(),
    timer = useRef(),
    alive = useRef(true),
    last = useRef(""),
    replay = useRef();
  const q = data?.questions[idx],
    answers = data?.attempts.filter((x) => x.question_id === q?.key) || [];
  const displayed = live?.text
    ? [...answers, {
        attempt_no: answers.length + 1,
        transcript: live.text,
        result: live,
        preview: true,
      }]
    : answers;
  const pending = q?.pending || live?.failed || msg.includes("보관했어요");
  const passed = q?.passed && data.done.includes(q.key);
  const showStatus = !live?.text || live.failed;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      sounds.close();
      clearTimeout(timer.current);
      player.current?.pause();
      mic.current?.stream.getTracks().forEach((t) => t.stop());
      URL.revokeObjectURL(last.current);
    };
  }, [sounds]);
  useEffect(() => {
    if (displayed.length && !finish)
      latestAnswer.current?.scrollIntoView({
        block: "start",
        behavior: "smooth",
      });
    else window.scrollTo(0, 0);
  }, [idx, displayed.length, finish]);
  async function run(label, fn) {
    sounds.prepare();
    wait(label);
    say("");
    try {
      await fn();
    } catch (e) {
      if (!logged()) {
        setAuth(false);
        setLive(null);
        set(null);
        end(false);
        save("");
        player.current?.pause();
      }
      say(e.message);
    } finally {
      wait("");
    }
  }
  function params(question = q, d = data) {
    return { key: question.key, assignment: d.assignment };
  }
  async function speak(question = q, d = data, answer = false) {
    player.current?.pause();
    replay.current?.pause();
    try {
      const { mp3 } = await withDeadline(
        (signal) => api("audio", { ...params(question, d), answer }, "student", null, signal),
        15000,
        "재생 준비 시간 초과",
      );
      if (!alive.current) return;
      const a = new Audio("data:audio/mpeg;base64," + mp3);
      player.current = a;
      sounds.stop();
      const current = d.questions.find((item) => item.key === question.key);
      const count = d.attempts.filter((item) => item.question_id === question.key).length;
      if (current && !current.pending && (count < 2 || current.repeat)) {
        a.onended = () => {
          if (alive.current && player.current === a) sounds.play("ready");
        };
      }
      await withDeadline((signal) => {
        signal.addEventListener("abort", () => a.pause());
        return a.play();
      }, 5000, "재생 시간 초과");
    } catch {
      say("소리를 재생할 수 없어요. 글을 읽고 계속할 수 있어요.");
    }
  }
  function open() {
    run("숙제를 불러오고 있어요", async () => {
      const d = await api("start");
      set(d);
      const i = d.done.length;
      move(i);
      if (i && i === d.questions.length) end(true);
      else if (d.questions[i]) {
        reveal(false);
        await speak(d.questions[i], d, d.questions[i].repeat);
      }
    });
  }
  async function send(blob) {
    await run(blob ? "녹음을 변환하고 있어요" : "피드백을 불러오고 있어요", async () => {
      setRetryClip(null);
      let wav;
      if (blob) {
        try {
          wav = await withDeadline(() => encodeRecording(blob), 12000, "녹음 변환 시간 초과");
        } catch {
          setRetryClip(blob);
          throw Error("녹음을 변환하지 못했어요. 다시 보내거나 새로 녹음해 주세요.");
        }
        wait("녹음을 보내고 서버 응답을 기다리고 있어요");
      }
      let d;
      // The server saves the transcript before streaming feedback.
      let hasTranscript = !!live?.text;
      try {
        d = await submitAttempt(
          { ...params(), number: answers.length + 1, request: crypto.randomUUID(), wav },
          (part) => {
            if (Object.hasOwn(submissionProgress, part.type)) {
              wait(submissionProgress[part.type]);
              return;
            }
            if (part.type === "transcript") hasTranscript = true;
            setLive((old) => ({ ...old, ...part, failed: false }));
          },
        );
      } catch (error) {
        if (hasTranscript) {
          setLive((old) => ({ ...old, failed: true }));
        } else if (blob && !error.message.includes("보관했어요")) {
          setRetryClip(blob);
        }
        throw error;
      }
      set(d);
      setLive(null);
      show(false);
      if (d.questions[idx].passed && d.done.includes(q.key)) {
        wait("다음 문제를 준비하고 있어요");
        await advance(d);
        return;
      }
      wait("재생을 준비하고 있어요");
      if (d.done.includes(q.key)) sounds.play("reward");
      else if (answers.length === 1 && !d.questions[idx].repeat)
        sounds.play("feedback");
      if (answers.length === 0) await speak(q, d);
      if (answers.length === 1) {
        if (d.questions[idx].repeat) {
          reveal(true);
          await speak(q, d, true);
        } else reveal(false);
      }
    });
  }
  async function toggle() {
    if (record) {
      if (mic.current.state === "recording") mic.current.stop();
      return;
    }
    player.current?.pause();
    player.current = null;
    replay.current?.pause();
    sounds.prepare();
    let stream;
    wait("마이크 준비 중");
    say("");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Finish the cue before opening the recording so it stays out of the answer.
      const duration = sounds.play("start");
      if (duration)
        await new Promise((resolve) => setTimeout(resolve, duration + 50));
      sounds.stop();
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const m = new MediaRecorder(stream),
        chunks = [];
      mic.current = m;
      const startedAt = performance.now();
      m.ondataavailable = (e) => chunks.push(e.data);
      m.onstop = () => {
        clearTimeout(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        sounds.play("stop");
        rec(false);
        const blob = new Blob(chunks, { type: m.mimeType });
        URL.revokeObjectURL(last.current);
        last.current = URL.createObjectURL(blob);
        save({ src: last.current, duration: (performance.now() - startedAt) / 1000 });
        send(blob);
      };
      m.start();
      setRetryClip(null);
      rec(true);
      timer.current = setTimeout(() => {
        if (m.state === "recording") m.stop();
      }, 30000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      say("마이크 사용을 허용하고 Safari 또는 Chrome에서 열어 주세요.");
    } finally {
      wait("");
    }
  }
  async function advance(d) {
    player.current?.pause();
    replay.current?.pause();
    save("");
    show(false);
    say("");
    if (idx + 1 === d.questions.length) {
      sounds.prepare();
      sounds.play("finish");
      end(true);
      return;
    }
    reveal(false);
    move(idx + 1);
    await speak(d.questions[idx + 1], d);
  }
  function next() {
    run("질문 준비 중", () => advance(data));
  }
  return (
    <main className="lesson">
      <div className="lesson-wrap">
        <Header title="영어회화 숙제">
          {auth && (
            <button
              aria-label="회화 효과음"
              aria-pressed={soundOn}
              disabled={record || busy === "마이크 준비 중"}
              onClick={() => setSoundOn(sounds.toggle())}
            >
              {soundOn ? "🔊" : "🔇"}
            </button>
          )}
          {q && !finish && (
            <b>
              {idx + 1} / {data.questions.length} 문제
            </b>
          )}
        </Header>
        {!auth ? (
          <Connect />
        ) : !data ? (
          <section className="paper center">
            <Art />
            <h2>영어로 답해 봐요</h2>
            <p>
              질문을 듣고 답하면 한국어로 힌트를 줄게요. 90점 이상이면 바로 다음
              문제로 넘어가요. 두 번 모두 어려우면 AI 모범답안을 듣고 한 번 따라 말해요.
            </p>
            <p>
              한 문제를 마치면 2코인! 답변 최고점이 80점 이상이면 +1코인,
              90점 이상이면 +2코인이에요. 두 번 모두 어려웠다면 따라 말하기를
              마치고 +1코인을 받아요.
            </p>
            <button disabled={!!busy} className="primary" onClick={open}>
              이번 주 숙제 시작 · 이어하기
            </button>
          </section>
        ) : !data.questions.length ? (
          <p className="paper">이번 주 영어회화 숙제가 아직 없어요.</p>
        ) : finish ? (
          <section className="paper center">
            <Art n={3} />
            <h2>{data.questions.length}문제를 모두 마쳤어요!</h2>
            <div className="coin-win">
              🪙 영어회화로 {data.coins ?? 0}코인을 모았어요!
            </div>
            <ScoreSummary scores={data.scores} />
            <Link to="/growth-stats">학습 기록 보기 ›</Link>
            <button
              onClick={() => {
                move(0);
                end(false);
              }}
            >
              표현 다시 보기
            </button>
          </section>
        ) : (
          <>
            <progress
              aria-label="완료 문항"
              max={data.questions.length}
              value={data.done.length}
            />
            <section className="welcome">
              <Art />
              <div>
                <h2 lang="en">{q.english}</h2>
                {q.korean && <p>{q.korean}</p>}
              </div>
            </section>
            {displayed.map((a, i) => (
              <React.Fragment key={a.attempt_no}>
                <section
                  className="paper mine"
                  ref={i === displayed.length - 1 ? latestAnswer : null}
                >
                  <b>
                    {a.attempt_no === 3
                      ? "따라 말하기"
                      : a.attempt_no + "차 답변"} · 내가 한 말
                  </b>
                  <p lang="en">{a.transcript}</p>
                </section>
                <section
                  className="paper coach"
                  aria-busy={!!a.preview && !a.result.failed}
                >
                  {a.preview && !a.result.failed && (
                    <FeedbackProgress type={a.result.type} repeat={a.attempt_no === 3} />
                  )}
                  {a.result.strength_ko && <b>{a.result.strength_ko}</b>}
                  {a.result.feedback_ko && <p>
                    {a.preview || a.attempt_no === 3
                      ? ""
                      : a.result.grammar_ok
                        ? "표현 가이드 · "
                        : "문법 가이드 · "}
                    {a.result.feedback_ko}
                  </p>}
                  {a.result.failed && (
                    <p>피드백을 끝까지 받지 못했어요. 아래에서 다시 받아 보세요.</p>
                  )}
                  <AnswerScore
                    score={a.result.score}
                    previous={a.attempt_no === 2 ? answers[0]?.result.score : null}
                  />
                  {a.result.upgrade_en && (
                    <div className="upgrade">
                      <b>더 자연스럽게</b>
                      <p lang="en">{a.result.upgrade_en}</p>
                      <p lang="ko">{a.result.upgrade_ko}</p>
                    </div>
                  )}
                </section>
              </React.Fragment>
            ))}
            {data.rewards?.[q.key] > 0 && (
              <div className="paper coin-win">
                🪙 이번 문제 +{data.rewards[q.key]}코인 · 이번 주 회화{" "}
                {data.coins}코인
              </div>
            )}
            {clip && !record && busy !== "마이크 준비 중" && (
              <RecordingPlayer
                mediaRef={replay}
                src={clip.src}
                durationHint={clip.duration}
                onPlay={() => {
                  sounds.stop();
                  player.current?.pause();
                }}
              />
            )}
            {q.repeat && (
              <section className="paper correct">
                <b>AI 모범답안을 듣고 한 번 따라 말해요</b>
                <h2 lang="en">{q.answer}</h2>
                <p lang="ko">{q.meaning}</p>
                <button
                  disabled={record || !!busy}
                  onClick={() =>
                    run("재생 준비 중", () => speak(q, data, true))
                  }
                >
                  ▷ 모범답안 다시 듣기
                </button>
              </section>
            )}
            <fieldset disabled={!!busy}>
              <button
                disabled={record}
                onClick={() => run("재생 준비 중", () => speak())}
              >
                ▷ 다시 듣기
              </button>
              {!passed && (answers.length < 2 || q.repeat) && !pending && (
                <button className="primary mic" onClick={toggle}>
                  {record ? "■ 정지" : "● 녹음"}
                </button>
              )}
              <button disabled={record} onClick={() => show(!hint)}>
                도움말
              </button>
            </fieldset>
            {retryClip && !record && (
              <button disabled={!!busy} onClick={() => send(retryClip)}>
                녹음 다시 보내기
              </button>
            )}
            {hint && (
              <p className="paper">
                {answers[0]?.result.next_goal_ko ||
                  "질문을 다시 듣고, 나에 대한 이야기로 한 문장을 만들어 봐요."}
              </p>
            )}

            {passed ? (
              <button disabled={!!busy} className="primary" onClick={next}>
                {idx + 1 === data.questions.length ? "결과 보기" : "다음 문제 ›"}
              </button>
            ) : answers.length < 2 || q.repeat ? (
              pending ? (
                <button disabled={!!busy} onClick={() => send()}>
                  피드백 다시 받기
                </button>
              ) : (
                <p className="center">
                  {record
                    ? "말한 뒤 정지를 눌러요 · 최대 30초"
                    : q.repeat
                      ? "녹음을 누르고 모범답안을 따라 말해요."
                      : answers.length
                        ? "같은 질문에 한 번 더 답해 봐요."
                        : "녹음을 눌러 영어로 답해 보세요."}
                </p>
              )
            ) : !revealed && !data.done.includes(q.key) ? (
              <button
                disabled={!!busy}
                className="primary"
                onClick={() =>
                  run("모범답안 준비 중", async () => {
                    const d = await api("reveal", params());
                    set(d);
                    reveal(true);
                    const duration = sounds.play("reward");
                    if (duration)
                      await new Promise((resolve) => setTimeout(resolve, duration));
                    if (!alive.current) return;
                    await speak(q, d, true);
                  })
                }
              >
                모범답안 보기
              </button>
            ) : (
              <>
                <section className="paper correct">
                  <b>모범답안</b>
                  <h2 lang="en">{q.answer}</h2>
                  <p lang="ko">{q.meaning}</p>
                  <button
                    disabled={!!busy}
                    onClick={() =>
                      run("재생 준비 중", () => speak(q, data, true))
                    }
                  >
                    ▷ 모범답안 듣기
                  </button>
                  <details>
                    <summary>표현 정리</summary>
                    {answers[1].result.next_goal_ko}
                  </details>
                </section>
                <button disabled={!!busy} className="primary" onClick={next}>
                  {idx + 1 === data.questions.length
                    ? "결과 보기"
                    : "다음 문제 ›"}
                </button>
              </>
            )}
          </>
        )}
        <p className={showStatus && busy ? "waiting-status" : undefined} role="status" aria-atomic="true">
          {showStatus && busy && <span className="waiting-spinner" aria-hidden="true" />}
          {showStatus && (busy || msg)}
        </p>
      </div>
    </main>
  );
}
