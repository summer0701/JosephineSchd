import React from "react";
import { Player } from "@remotion/player";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

const colors = ["#ffba21", "#9458fa", "#ff567d", "#13cbbb", "#558bff"];

function Burst({ score, gain }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 10, stiffness: 190 } });
  const opacity = interpolate(frame, [34, 44], [1, 0], { extrapolateLeft: "clamp" });
  const value = score - gain + Math.round(gain * Math.min(frame / 12, 1));
  return (
    <svg width="240" height="170" style={{ opacity }}>
      {Array.from({ length: 30 }, (_, i) => {
        const angle = (i / 30) * Math.PI * 2;
        const t = frame / fps;
        const speed = 100 + (i * 37) % 115;
        const x = 120 + Math.cos(angle) * speed * t;
        const y = 62 + (Math.sin(angle) * speed - 80) * t + 200 * t * t;
        return (
          <rect key={i} width="6" height="11" rx="2" fill={colors[i % colors.length]}
            transform={`translate(${x} ${y}) rotate(${i * 47 + frame * 13})`} />
        );
      })}
      <g transform={`translate(120 64) scale(${pop})`} textAnchor="middle" fontWeight="900">
        <rect x="-60" y="-33" width="120" height="66" rx="22" fill="#ffdd62" stroke="white" strokeWidth="4" />
        <text y="0" fontSize="29" fill="#251858">{value}점</text>
        <text y="22" fontSize="17" fill="#833600">+{gain}점!</text>
      </g>
    </svg>
  );
}

export default function ScoreFanfare({ score, gain }) {
  return (
    <Player component={Burst} inputProps={{ score, gain }} autoPlay initiallyMuted
      compositionWidth={240} compositionHeight={170} durationInFrames={45} fps={30}
      style={{ width: 240, height: 170, pointerEvents: "none" }} />
  );
}
