const tones = {
  ready: [659, 880],
  start: [988],
  stop: [660, 494],
  feedback: [784, 988],
  reward: [784, 988, 1319],
  finish: [523, 659, 784, 1047, 1319],
};

export function createConversationSounds() {
  let context;
  let output;
  let enabled = true;
  try {
    enabled = localStorage.getItem("conversationSounds") !== "off";
  } catch {
    // Storage may be disabled in private browsing.
  }

  function prepare() {
    if (!enabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context ??= new AudioContext();
      if (context.state !== "running") context.resume().catch(() => {});
    } catch {
      // The lesson also works without Web Audio.
    }
  }

  function stop() {
    output?.disconnect();
    output = null;
  }

  function play(name) {
    stop();
    if (!enabled || context?.state !== "running") return 0;
    try {
      output = context.createGain();
      output.connect(context.destination);
      const step = name === "finish" ? 0.13 : 0.09;
      const now = context.currentTime;
      tones[name].forEach((frequency, i) => {
        const at = now + i * step;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.085, at + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + step);
        oscillator.connect(gain);
        gain.connect(output);
        oscillator.start(at);
        oscillator.stop(at + step);
      });
      return tones[name].length * step * 1000;
    } catch {
      stop();
      return 0;
    }
  }

  return {
    get enabled() {
      return enabled;
    },
    prepare,
    play,
    stop,
    toggle() {
      enabled = !enabled;
      if (enabled) {
        prepare();
        play("ready");
      } else stop();
      try {
        localStorage.setItem("conversationSounds", enabled ? "on" : "off");
      } catch {
        // Keep the setting for this session.
      }
      return enabled;
    },
    close() {
      stop();
      context?.close().catch(() => {});
      context = null;
    },
  };
}
