import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import RecordingPlayer from "../components/RecordingPlayer";

export default function RecordingPlayback({ sample }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const clip = file || sample;

  useEffect(() => {
    const src = file?.src;
    return () => { if (src) URL.revokeObjectURL(src); };
  }, [file]);

  function openFile(event) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (selected) {
      setFile({
        src: URL.createObjectURL(selected),
        name: selected.name,
      });
    }
  }

  return (
    <main className="recording-page">
      <div className="recording-page__content">
        <Link className="recording-page__back" to="/conversation">← 영어회화</Link>
        <div className="recording-page__heading">
          <h1>녹음 듣기</h1>
          <button className="recording-page__open" type="button" onClick={() => input.current.click()}>
            파일 열기
          </button>
          <input ref={input} type="file" accept="video/*,audio/*,.webm,.m4a"
            aria-label="녹화 또는 녹음 파일" hidden onChange={openFile} />
        </div>
        {clip && <RecordingPlayer src={clip.src} />}
        <p className="recording-page__file">{clip?.name || "녹음이나 영상 파일의 음성을 들을 수 있어요."}</p>
      </div>
    </main>
  );
}
