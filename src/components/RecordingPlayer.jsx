import React, { useEffect, useRef, useState } from "react";
import "../styles/recordingPlayer.css";

function formatTime(seconds) {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export default function RecordingPlayer(props) {
  return <Player key={props.src} {...props} />;
}

function Player({ src, durationHint = 0, mediaRef, onPlay }) {
  const localRef = useRef(null);
  const media = mediaRef || localRef;
  const [duration, setDuration] = useState(durationHint);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const position = duration ? Math.min(time, duration) : 0;
  const elapsed = formatTime(time);
  const total = duration ? formatTime(duration) : "–:––";

  useEffect(() => {
    const element = media.current;
    return () => {
      if (!element.paused) element.pause();
    };
  }, [media]);

  function updateTime(event) {
    const { currentTime, duration: length, seekable } = event.currentTarget;
    setTime(currentTime);
    if (Number.isFinite(length)) {
      setDuration(length);
    } else if (seekable.length) {
      setDuration(Math.max(durationHint, seekable.end(seekable.length - 1)));
    }
  }

  function seek(event) {
    const element = media.current;
    element.currentTime = Number(event.target.value);
    setTime(element.currentTime);
  }

  async function togglePlay() {
    const element = media.current;
    if (!element.paused) {
      element.pause();
      return;
    }
    setError("");
    if (element.ended) element.currentTime = 0;
    try {
      await element.play();
    } catch (playbackError) {
      if (playbackError.name !== "AbortError") setError("이 파일의 음성을 재생할 수 없어요.");
    }
  }

  return (
    <div className="recording-player" role="group" aria-label="내 녹음">
      <audio ref={media} src={src} preload="metadata"
        onLoadedMetadata={updateTime} onDurationChange={updateTime}
        onTimeUpdate={updateTime} onSeeked={updateTime}
        onPlay={onPlay} onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onError={() => { setPlaying(false); setError("이 파일의 음성을 재생할 수 없어요."); }} />
      <div className="recording-player__row">
        <button type="button" onClick={togglePlay} aria-label={playing ? "일시정지" : "재생"}>
          <span aria-hidden="true" className={playing ? "recording-player__pause" : "recording-player__play"} />
        </button>
        <input type="range" min="0" max={duration || 1} step="any" value={position}
          aria-label="재생 위치" aria-valuetext={`${elapsed} / ${total}`}
          style={{ "--progress": `${duration ? position / duration * 100 : 0}%` }}
          disabled={!duration} onChange={seek} />
        <span className="recording-player__time">{elapsed} / {total}</span>
      </div>
      {error && <p className="recording-player__error" role="status">{error}</p>}
    </div>
  );
}
