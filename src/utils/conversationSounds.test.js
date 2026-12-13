import { createConversationSounds } from "./conversationSounds";

const original = window.AudioContext;
afterEach(() => {
  window.AudioContext = original;
  localStorage.removeItem("conversationSounds");
});

test("the lesson can proceed without Web Audio", () => {
  window.AudioContext = undefined;
  const sounds = createConversationSounds();
  sounds.prepare();
  expect(sounds.play("start")).toBe(0);
  sounds.close();
});

test("muting stops the current cue and persists across lessons", () => {
  const disconnect = jest.fn();
  const start = jest.fn();
  const close = jest.fn().mockResolvedValue();
  window.AudioContext = class {
    state = "running";
    currentTime = 0;
    close = close;
    createGain() {
      return {
        connect() {},
        disconnect,
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
      };
    }
    createOscillator() {
      return { frequency: {}, connect() {}, start, stop() {} };
    }
  };
  const sounds = createConversationSounds();
  sounds.prepare();
  expect(sounds.play("start")).toBeGreaterThan(0);
  expect(start).toHaveBeenCalledTimes(1);
  expect(sounds.toggle()).toBe(false);
  expect(disconnect).toHaveBeenCalled();
  expect(sounds.play("stop")).toBe(0);
  expect(createConversationSounds().enabled).toBe(false);
  expect(sounds.toggle()).toBe(true);
  for (const cue of ["ready", "stop", "feedback", "reward", "finish"]) {
    expect(sounds.play(cue)).toBeGreaterThan(0);
  }
  sounds.close();
  expect(close).toHaveBeenCalledTimes(1);
});
