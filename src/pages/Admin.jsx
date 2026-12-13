import React, { useEffect, useState } from "react";
import { ScoreSummary, changeLabel } from "../components/AnswerScore";
import { Link } from "react-router-dom";
import LegacyDashboard from "./LegacyDashboard";
import { Weeks } from "./Conversation";
import {
  api,
  forget,
  logged,
  week,
  openTeacherLogin,
  finishTeacherLogin,
} from "../utils/lesson";
const labels = {
  past_tense: "과거형",
  agreement: "수 일치",
  word_order: "어순",
  article: "관사",
  preposition: "전치사",
  vocabulary: "어휘",
  incomplete: "문장 완성",
  off_topic: "질문 이해",
};
const counts = (m) =>
  Object.entries(m)
    .map(([tag, ids]) => labels[tag] + " " + ids.length + "개")
    .join(", ") || "—";
const rate = ([a, b]) => (b ? Math.round((a * 100) / b) + "%" : "—");
const status = (s) =>
  !s.total
    ? "미배정"
    : !s.first[1]
      ? "미제출"
      : s.done === s.total
        ? "완료"
        : "진행 중";
const request = (action, data) => api(action, data, "teacher");
function Detail({ row, w, run, copy, cls }) {
  const { parent: p, summary: s, id, key } = row;
  const [student, setStudent] = useState(row.edit || s.feedback);
  const [body, setBody] = useState(p?.edited_ko || p?.draft_ko || "");
  const saved = p?.edited_ko || p?.draft_ko;
  return (
    <section className="paper lesson-form">
      <h2>
        {row.name} · {cls} · {w} 주
      </h2>
      <p>
        스스로 고침　{counts(s.fixed)}　두 번 모두 어려움　
        {counts(s.persistent)}
      </p>
      <ScoreSummary scores={s.scores} />
      <details>
        <summary>문항별 답변과 피드백</summary>
        {row.questions.map((q) => (
          <article className="paper" key={q.question_id}>
            <b>{q.english}</b>
            {row.attempts
              .filter((x) => x.question_id === q.question_id)
              .map((a) => (
                <p key={a.attempt_no}>
                  {a.attempt_no === 3 ? "따라 말하기" : a.attempt_no + "차"}　
                  {a.transcript}
                  {a.result.score && (
                    <strong> · {a.result.score.total}점</strong>
                  )}
                  <br />
                  {a.result.strength_ko} {a.result.feedback_ko}{" "}
                  {a.result.weakness_tags.map((x) => labels[x]).join(", ")}
                  {a.result.upgrade_en && (
                    <span>
                      {" "}
                      · 추천 표현 {a.result.upgrade_en} ({a.result.upgrade_ko})
                    </span>
                  )}
                  {a.result.example_en && (
                    <span>
                      {" "}
                      · AI 모범답안 {a.result.example_en} ({a.result.example_ko}
                      )
                    </span>
                  )}
                </p>
              ))}
          </article>
        ))}
      </details>
      {!!s.first[1] && (
        <>
          <h3>학생에게 보낼 피드백</h3>
          <textarea
            aria-label="학생 피드백"
            value={student}
            onChange={(e) => setStudent(e.target.value)}
          />
          <div>
            <button
              onClick={() =>
                run("save", { id, key, text: student, type: "student" })
              }
            >
              학생용 저장
            </button>{" "}
            <button disabled={!student.trim()} onClick={() => copy(student)}>
              학생 피드백 복사
            </button>
          </div>
        </>
      )}
      <h3>학부모용 주간 리포트</h3>
      <button onClick={() => run("generate", { id })}>최신 초안 만들기</button>
      {p && (
        <>
          {p.status === "stale" && (
            <div className="paper">
              <b>재검토 필요</b>
              <p>
                {p.source_hash === key
                  ? p.draft_ko
                  : "학습 기록이 변경됐어요. 최신 초안을 생성해 주세요."}
              </p>
            </div>
          )}
          <textarea
            rows="8"
            aria-label="학부모 리포트"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div>
            <button onClick={() => run("save", { id, key, text: body })}>
              수정 저장
            </button>{" "}
            <button
              onClick={() => run("save", { id, key, text: body, review: true })}
            >
              검토 완료
            </button>{" "}
            <button
              className="primary"
              disabled={
                p.status !== "reviewed" ||
                saved !== body ||
                p.source_hash !== key
              }
              onClick={() => copy(body, row)}
            >
              학부모용 복사
            </button>
          </div>
        </>
      )}
      <details>
        <summary>계정 연결 관리</summary>
        <button
          onClick={() => {
            if (
              window.confirm(
                "기존 계정 연결을 해제하고 코드를 다시 발급할까요?",
              )
            )
              run("invite", { id, name: row.name });
          }}
        >
          연결 해제 후 재발급
        </button>
      </details>
    </section>
  );
}
export default function Admin() {
  const [auth, enter] = useState(logged("teacher")),
    [data, set] = useState(),
    [cls, choose] = useState(""),
    [w, date] = useState(week()),
    [id, pick] = useState(""),
    [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [query, search] = useState(""),
    [filter, limit] = useState(""),
    [fallback, manual] = useState(""),
    [usage, meter] = useState(),
    [matches, resolveNames] = useState(null),
    [issued, issue] = useState(null);
  useEffect(() => {
    if (
      !/[?&](code|error)=/.test(window.location.search) &&
      !window.location.hash.includes("error=")
    )
      return;
    wait(true);
    finishTeacherLogin()
      .then(() => enter(true))
      .catch((e) => say(e.message))
      .finally(() => wait(false));
  }, []);
  useEffect(() => {
    if (!auth) return;
    let active = true;
    set(null);
    pick("");
    issue(null);
    resolveNames(null);
    say("");
    manual("");
    request("admin", { cls, week: w })
      .then((d) => {
        if (active) set(d);
      })
      .catch((e) => active && say(e.message));
    return () => {
      active = false;
    };
  }, [auth, cls, w]);
  const group = data?.cls;
  async function run(action, more = {}) {
    wait(true);
    say("");
    manual("");
    try {
      const args = { cls: group, week: w };
      const result = await request(action, { ...args, ...more });
      if (action === "usage") {
        meter(result);
        return;
      }
      if (action === "invite") {
        if (result.choices?.length) {
          resolveNames({ ...result, names: more.names });
          say(
            "여러 반에 있는 아이디만 반을 선택해 주세요. 아직 발급 전이에요.",
          );
          window.scrollTo(0, 0);
          return;
        }
        resolveNames(null);
        issue((old) => ({
          ...result,
          issued: [
            ...(old?.issued || []).filter(
              (x) =>
                !result.issued.some(
                  (y) => y.name === x.name && y.cls === x.cls,
                ),
            ),
            ...result.issued,
          ],
        }));
        window.scrollTo(0, 0);
      }
      set(await request("admin", args));
      say(
        action === "invite"
          ? result.issued.length +
              "명 발급 · 기존 학생 " +
              result.skipped.length +
              "명 유지"
          : action === "sync"
            ? result.total + "문항 반영 · 버전 " + result.version
            : action === "generate"
              ? "초안을 준비했습니다."
              : "저장했습니다.",
      );
    } catch (e) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  async function copy(text, row) {
    manual("");
    if (row) {
      try {
        const fresh = (
          await request("admin", { cls: group, week: w, id: row.id })
        ).rows[0];
        if (
          fresh.key !== row.key ||
          fresh.parent?.status !== "reviewed" ||
          fresh.parent.edited_ko !== text
        )
          throw Error();
      } catch {
        say("복사 전에 최신 리포트를 다시 확인해 주세요.");
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      say("복사했어요.");
    } catch {
      manual(text);
      say("아래 내용을 선택해 복사해 주세요.");
    }
  }
  const rows = data?.rows.filter(
    (x) => x.name.includes(query) && (!filter || status(x.summary) === filter),
  );
  const row = rows?.find((x) => x.id === id);
  return (
    <main className="lesson">
      <div className="lesson-wrap wide">
        <header className="lesson-head">
          <Link to="/">‹</Link>
          <h1>영어회화 관리</h1>
          {auth && (
            <button
              onClick={() => {
                forget("teacher");
                enter(false);
                set(null);
                manual("");
                say("");
                meter(null);
                issue(null);
              }}
            >
              로그아웃
            </button>
          )}
        </header>
        {!auth ? (
          <section className="paper lesson-form">
            <h2>관리자 로그인</h2>
            <p>지정된 관리자 Google 계정으로 로그인해 주세요.</p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => openTeacherLogin().catch((e) => say(e.message))}
            >
              {busy ? "권한 확인 중…" : "Google로 로그인"}
            </button>
            <p role="alert">{msg}</p>
          </section>
        ) : (
          <>
            <p role="status" className="notice">
              {busy ? "처리 중…" : msg}
            </p>
            {matches && (
              <form
                className="paper lesson-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const selections = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  run("invite", { names: matches.names, selections });
                }}
              >
                <h2>중복 아이디의 반 선택</h2>
                <p>
                  아래 아이디만 반을 선택하세요. 나머지는 로그인 명단에서
                  자동으로 찾습니다.
                </p>
                {matches.choices.map(({ name, index, classes }) => (
                  <label key={index + ":" + name}>
                    {index + 1}번째 · {name}
                    <select
                      required
                      name={String(index)}
                      defaultValue=""
                      aria-label={name + " 반 선택 " + (index + 1)}
                    >
                      <option value="" disabled>
                        반 선택
                      </option>
                      {classes.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {matches.missing.length > 0 && (
                  <p>명단에 없어 제외할 아이디　{matches.missing.join(", ")}</p>
                )}
                <button className="primary" disabled={busy}>
                  선택한 반으로 일괄 발급
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    resolveNames(null);
                    say("");
                  }}
                >
                  취소
                </button>
              </form>
            )}
            {issued && (
              <section className="paper lesson-form">
                <h2>학생별 개인 코드</h2>
                {issued.issued.length > 0 && (
                  <p>
                    발급 후 24시간 동안 한 번만 쓸 수 있어요. 창을 닫으면 코드를
                    다시 볼 수 없어요. 학생별로 복사해 전달해 주세요.
                  </p>
                )}
                {issued.issued.map(({ name, code, cls }) => (
                  <div key={JSON.stringify([cls, name])} className="tools">
                    <strong>
                      {name} · {cls}
                    </strong>
                    <code>{code}</code>
                    <button
                      onClick={() => copy(code)}
                      aria-label={name + " " + cls + " 코드 복사"}
                    >
                      코드 복사
                    </button>
                  </div>
                ))}
                {issued.missing?.length > 0 && (
                  <p>
                    미발급 · 로그인 명단에서 찾을 수 없어요　
                    {issued.missing.join(", ")}
                  </p>
                )}
                {issued.skipped.length > 0 && (
                  <p>기존 연결 유지　{issued.skipped.join(", ")}</p>
                )}
                <button
                  onClick={() => {
                    issue(null);
                    manual("");
                    say("");
                  }}
                >
                  닫기
                </button>
              </section>
            )}
            {fallback && (
              <textarea
                readOnly
                value={fallback}
                onFocus={(e) => e.target.select()}
              />
            )}
            {data && (
              <fieldset disabled={busy} className="lesson-form">
                <section className="paper lesson-form">
                  <h2>주간 리포트</h2>
                  <div className="tools">
                    <Weeks value={w} change={date} />
                    <select
                      aria-label="반"
                      value={group}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {data.classes.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      aria-label="학생 검색"
                      placeholder="학생 이름"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                    <select
                      aria-label="진행 상태"
                      value={filter}
                      onChange={(e) => limit(e.target.value)}
                    >
                      <option value="">전체 상태</option>
                      {["미배정", "미제출", "진행 중", "완료"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </div>
                  <div className="tools">
                    <button disabled={w !== week()} onClick={() => run("sync")}>
                      이번 주 자료 새로고침
                    </button>
                    <button className="primary" onClick={() => run("generate")}>
                      반 전체 초안 만들기
                    </button>
                    <button onClick={() => run("admin")}>목록 갱신</button>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          {[
                            "학생",
                            "완료",
                            "평균 점수 변화",
                            "정확도 1차 → 2차",
                            "스스로 고침",
                            "남은 연습",
                            "리포트",
                            "상세",
                          ].map((h) => (
                            <th key={h}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((x) => (
                          <tr key={x.id}>
                            <td>
                              {x.name}
                              <small>
                                {x.id.slice(0, 6)} ·{" "}
                                {x.connected
                                  ? "연결됨"
                                  : x.invited
                                    ? "코드 발급됨"
                                    : "미연결"}
                              </small>
                            </td>
                            <td>
                              {x.summary.done}/{x.summary.total}{" "}
                              {status(x.summary)}
                            </td>
                            <td>
                              {x.summary.scores ? (
                                <>
                                  {x.summary.scores.total.first} →{" "}
                                  {x.summary.scores.total.second}점{" "}
                                  <b>
                                    {changeLabel(x.summary.scores.total.delta)}
                                  </b>
                                </>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td>
                              {rate(x.summary.first)} → {rate(x.summary.second)}
                            </td>
                            <td>{counts(x.summary.fixed)}</td>
                            <td>{counts(x.summary.weak)}</td>
                            <td>
                              {{
                                draft: "초안",
                                reviewed: "검토 완료",
                                stale: "재검토 필요",
                              }[x.parent?.status] || "미작성"}
                            </td>
                            <td>
                              <button
                                onClick={() => {
                                  pick(x.id);
                                  manual("");
                                  say("");
                                }}
                              >
                                상세 · 복사
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!rows.length && <p>해당 학생이 없습니다.</p>}
                </section>
                {row && (
                  <Detail
                    key={id + row.key + row.edit + JSON.stringify(row.parent)}
                    {...{ row, w, run, copy, cls: group }}
                  />
                )}
                <details className="paper">
                  <summary>학생 등록과 무료 사용량</summary>
                  <p>
                    반을 구분하지 않고 로그인 아이디만 입력하세요. 여러 반에
                    있는 아이디만 반을 선택합니다. 이미 등록한 학생은 상세
                    화면에서 코드를 재발급하세요.
                  </p>
                  <form
                    className="tools"
                    onSubmit={(e) => {
                      e.preventDefault();
                      run("invite", {
                        names: new FormData(e.currentTarget)
                          .get("name")
                          .split(/[\n,\t]+/)
                          .map((x) => x.trim())
                          .filter(Boolean),
                      });
                    }}
                  >
                    <textarea
                      name="name"
                      required
                      rows={5}
                      aria-label="학생 아이디 목록"
                      onChange={() => {
                        if (matches) {
                          resolveNames(null);
                          say("");
                        }
                      }}
                      placeholder="아이디를 한 줄에 한 명씩 붙여 넣으세요. 쉼표로 구분해도 됩니다."
                    />
                    <button disabled={!!matches}>신규 학생별 코드 발급</button>
                  </form>
                  <button onClick={() => run("usage")}>사용량 확인</button>
                  {usage && (
                    <>
                      <p>
                        Groq 잔여량 ·{" "}
                        {usage.groq.active ? "무료 확인" : "설정 필요"} · 분{" "}
                        {usage.groq.remaining.GROQ_RPM}건 / 일{" "}
                        {usage.groq.remaining.GROQ_RPD}건 · 시간{" "}
                        {usage.groq.remaining.GROQ_ASH}초 / 일{" "}
                        {usage.groq.remaining.GROQ_ASD}초 {usage.groq.until}
                      </p>
                      <p>
                        Azure · {usage.azure.active ? "F0 확인" : "설정 필요"} ·
                        잔여 {usage.azure.remaining.AZURE_MONTHLY_CHARS}자{" "}
                        {usage.azure.until}
                      </p>
                      <p>DeepSeek 최근 30일 {usage.tokens}토큰</p>
                    </>
                  )}
                </details>
                <details>
                  <summary>기존 대시보드 예시</summary>
                  <LegacyDashboard />
                </details>
              </fieldset>
            )}
          </>
        )}
      </div>
    </main>
  );
}
