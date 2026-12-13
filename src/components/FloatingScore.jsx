import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import "../styles/floatingScore.css";

const ScoreFanfare = lazy(() =>
  import("./ScoreFanfare").catch(() => ({ default: () => null }))
);

export default function FloatingScore({ score, label = "최종 점수", attempts }) {
  const previous = useRef(score);
  const [gain, setGain] = useState(0);
  const badge = useRef(null);

  useEffect(() => {
    const nav = document.querySelector(".navbar");
    if (!nav) return;
    const position = () => {
      badge.current.style.top = nav.offsetHeight + 10 + "px";
    };
    position();
    if (!window.ResizeObserver) return;
    const observer = new ResizeObserver(position);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const delta = score - previous.current;
    previous.current = score;
    setGain(Math.max(0, delta));
    if (delta <= 0) return;
    const timer = setTimeout(() => setGain(0), 2000);
    return () => clearTimeout(timer);
  }, [score]);

  return (
    <div className="score-space">
      <output ref={badge} className="floating-score" aria-live="polite" aria-atomic="true">
        <span aria-hidden="true">★</span>
        {attempts != null && <span>{attempts}회 · </span>}
        {label} <strong>{score}점</strong>
        {gain > 0 && (
          <span className="score-burst" aria-hidden="true" key={score}>
            <span className="score-gain">+{gain}점</span>
            {!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches && (
              <Suspense fallback={null}>
                <ScoreFanfare score={score} gain={gain} />
              </Suspense>
            )}
          </span>
        )}
      </output>
    </div>
  );
}
