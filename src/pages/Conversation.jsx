import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  api,
  configured,
  encodeRecording,
  forget,
  logged,
  login,
  signup,
  name,
  week,
  period,
} from "../utils/lesson";
import { clearLoginSession } from "../utils/loginSession";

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
export function SignIn({ role = "student", onLogin }) {
  const [joining, join] = useState(false);
  const [msg, set] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    wait(true);
    try {
      if (joining) {
        await signup(f.get("email").trim(), f.get("password"));
        join(false);
        set(
          "이메일에서 가입을 확인한 뒤 이 화면으로 돌아와 로그인해 주세요. 이미 가입했다면 기존 비밀번호를 사용하세요.",
        );
        return;
      }
      await login(
        role,
        f.get("email").trim(),
        f.get("password"),
        f.get("code")?.trim(),
      );
      onLogin();
    } catch (e) {
      set(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <form className="paper lesson-form" onSubmit={submit}>
      <h2>
        {joining
          ? "회화 계정 만들기"
          : role === "student"
            ? "영어회화 계정 연결"
            : "선생님 로그인"}
      </h2>
      {!configured ? (
        <p>
          회화 서버를 준비 중이에요. 기존 플래시카드는 바로 이용할 수 있어요.
        </p>
      ) : (
        <>
          {joining && (
            <p>
              인증 메일을 받고 사용할 비밀번호를 8자 이상 입력해 주세요. 관리자
              권한은 등록된 선생님 이메일에만 부여됩니다.
            </p>
          )}
          {!joining && role === "student" && (
            <p>
              선생님이 알려 준 회화 계정으로 로그인해요. 처음 한 번만 초대
              코드가 필요해요.
            </p>
          )}
          <input
            name="email"
            aria-label="이메일"
            type="email"
            autoComplete="username"
            required
            placeholder="이메일"
          />
          <input
            name="password"
            aria-label="비밀번호"
            type="password"
            autoComplete={joining ? "new-password" : "current-password"}
            minLength={joining ? 8 : undefined}
            required
            placeholder="비밀번호"
          />
          {!joining && role === "student" && (
            <input
              aria-label="초대 코드"
              name="code"
              placeholder="처음 연결할 때만 초대 코드 입력"
            />
          )}
          <button className="primary" disabled={busy}>
            {joining ? "가입 인증 메일 받기" : "로그인"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              join(!joining);
              set("");
            }}
          >
            {joining ? "로그인으로 돌아가기" : "처음이신가요? 계정 만들기"}
          </button>
        </>
      )}
      <p role="alert">{msg}</p>
    </form>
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
export function LessonStats() {
  const [w, set] = useState(week()),
    s = useSummary(w);
  return (
    <div className="lesson lesson-inline">
      <Header title="영어회화 기록">
        <Weeks value={w} change={set} />
      </Header>
      <div className="paper">
        {!s ? (
          <Link to="/conversation">회화 계정 연결 및 숙제 열기 ›</Link>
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
            <p>{s.strength}</p>
            {s.goal && <p>다음 목표　{s.goal}</p>}
          </>
        )}
      </div>
    </div>
  );
}
export function Conversation() {
  const [auth, setAuth] = useState(logged()),
    [data, set] = useState(),
    [idx, move] = useState(0),
    [msg, say] = useState(""),
    [busy, wait] = useState(""),
    [record, rec] = useState(false),
    [hint, show] = useState(false),
    [clip, save] = useState(""),
    [finish, end] = useState(false),
    [revealed, reveal] = useState(false);
  const feedbackEnd = useRef(),
    player = useRef(),
    mic = useRef(),
    timer = useRef(),
    alive = useRef(true),
    last = useRef(""),
    replay = useRef();
  const q = data?.questions[idx],
    answers = data?.attempts.filter((x) => x.question_id === q?.key) || [];
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      player.current?.pause();
      mic.current?.stream.getTracks().forEach((t) => t.stop());
      URL.revokeObjectURL(last.current);
    };
  }, []);
  useEffect(() => {
    if (answers.length)
      feedbackEnd.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    else window.scrollTo(0, 0);
  }, [idx, answers.length, finish]);
  async function run(label, fn) {
    wait(label);
    say("");
    try {
      await fn();
    } catch (e) {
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
      const { mp3 } = await api("audio", { ...params(question, d), answer });
      if (!alive.current) return;
      const a = new Audio("data:audio/mpeg;base64," + mp3);
      player.current = a;
      await a.play();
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
    await run("답변을 살펴보고 있어요", async () => {
      const d = await api("attempt", {
        ...params(),
        number: answers.length + 1,
        request: crypto.randomUUID(),
        wav: blob ? await encodeRecording(blob) : undefined,
      });
      set(d);
      show(false);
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
    replay.current?.pause();
    let stream;
    wait("마이크 준비 중");
    say("");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const m = new MediaRecorder(stream),
        chunks = [];
      mic.current = m;
      m.ondataavailable = (e) => chunks.push(e.data);
      m.onstop = () => {
        clearTimeout(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        rec(false);
        const blob = new Blob(chunks, { type: m.mimeType });
        URL.revokeObjectURL(last.current);
        last.current = URL.createObjectURL(blob);
        save(last.current);
        send(blob);
      };
      m.start();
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
  function next() {
    player.current?.pause();
    save("");
    show(false);
    say("");
    if (idx + 1 === data.questions.length) {
      end(true);
      return;
    }
    reveal(false);
    move(idx + 1);
    run("질문 준비 중", () => speak(data.questions[idx + 1]));
  }
  return (
    <main className="lesson">
      <div className="lesson-wrap">
        <Header title="영어회화 숙제">
          {q && !finish && (
            <b>
              {idx + 1} / {data.questions.length} 문제
            </b>
          )}
        </Header>
        {!auth ? (
          <SignIn onLogin={() => setAuth(true)} />
        ) : !data ? (
          <section className="paper center">
            <Art />
            <h2>영어로 두 번 말해 봐요</h2>
            <p>
              질문을 듣고 답하면 한국어로 힌트를 줄게요. 두 번 모두 어려우면 AI
              모범답안을 듣고 한 번 따라 말해요.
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
            {answers.map((a) => (
              <React.Fragment key={a.attempt_no}>
                <section className="paper mine">
                  <b>
                    {a.attempt_no === 3
                      ? "따라 말하기"
                      : a.attempt_no + "차 답변"}
                  </b>
                  <p>{a.transcript}</p>
                </section>
                <section className="paper coach">
                  <b>{a.result.strength_ko}</b>
                  <p>
                    {a.attempt_no === 3
                      ? ""
                      : a.result.grammar_ok
                        ? "표현 가이드 · "
                        : "문법 가이드 · "}
                    {a.result.feedback_ko}
                  </p>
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
            {clip && !record && (
              <audio
                ref={replay}
                controls
                src={clip}
                onPlay={() => player.current?.pause()}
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
              {(answers.length < 2 || q.repeat) && !q.pending && (
                <button className="primary mic" onClick={toggle}>
                  {record ? "■ 정지" : "● 녹음"}
                </button>
              )}
              <button disabled={record} onClick={() => show(!hint)}>
                도움말
              </button>
            </fieldset>
            {hint && (
              <p className="paper">
                {answers[0]?.result.next_goal_ko ||
                  "질문을 다시 듣고, 나에 대한 이야기로 한 문장을 만들어 봐요."}
              </p>
            )}

            {answers.length < 2 || q.repeat ? (
              q.pending || msg.includes("보관했어요") ? (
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
        <p ref={feedbackEnd} role="status">
          {busy || msg}
        </p>
        {auth && !record && !busy && (
          <button
            onClick={() => {
              forget("student");
              setAuth(false);
              set(null);
              end(false);
              save("");
              say("");
              player.current?.pause();
            }}
          >
            회화 계정 로그아웃
          </button>
        )}
      </div>
    </main>
  );
}
