import React from "react";

const rubric = [
  ["grammar", "문법", 40],
  ["relevance", "질문 이해", 40],
  ["detail", "구체성", 20],
];
export function changeLabel(delta) {
  return delta === 0 ? "유지" : delta > 0 ? "+" + delta + "점" : delta + "점";
}
export function AnswerScore({ score, previous }) {
  if (!score) return null;
  const gains = rubric
    .filter(([key]) => previous && score[key] > previous[key])
    .map(([, text]) => text);
  return (
    <div className="answer-score">
      <div className="score-title">
        <strong>
          {score.total}점 <small>/ 100</small>
        </strong>
        {previous && (
          <b>
            {previous.total} → {score.total}점　
            {changeLabel(score.total - previous.total)}
          </b>
        )}
      </div>
      {rubric.map(([key, label, max]) => (
        <div key={key} className="score-row">
          <span>{label}</span>
          <progress aria-label={label} value={score[key]} max={max} />
          <span>
            {score[key]} / {max}
          </span>
        </div>
      ))}
      {gains.length > 0 && <p>더 좋아진 부분　{gains.join(" · ")}</p>}
    </div>
  );
}
export function ScoreSummary({ scores }) {
  if (!scores) return null;
  const { total, count } = scores;
  return (
    <section className="answer-score">
      <b>두 번 답한 {count}문제 평균</b>
      <div className="score-title">
        <strong>
          {total.first}점 → {total.second}점
        </strong>
        <b>{changeLabel(total.delta)}</b>
      </div>
      {rubric.map(([key, label, max]) => (
        <div key={key} className="score-row">
          <span>{label}</span>
          <span>
            {scores[key].first} → {scores[key].second} / {max}
          </span>
          <span>{changeLabel(scores[key].delta)}</span>
        </div>
      ))}
      <small>
        AI가 인식한 문장을 기준으로 계산해요. 발음과 따라 말하기는 점수에
        들어가지 않아요.
      </small>
    </section>
  );
}
