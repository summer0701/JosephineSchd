import { withDeadline, encodeRecording } from "./lesson";

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  delete global.OfflineAudioContext;
  delete global.TextEncoder;
});

test("a stalled operation releases the caller even when abort is ignored", async () => {
  let signal;
  const result = withDeadline((s) => {
    signal = s;
    return new Promise(() => {});
  }, 60000, "timeout");
  jest.advanceTimersByTime(60000);
  await expect(result).rejects.toThrow("timeout");
  expect(signal.aborted).toBe(true);
});

test("identifies a stream that closes before delivering the result", async () => {
  const { readEvents } = require("./lesson");
  const originalDecoder = global.TextDecoder;
  global.TextDecoder = require("util").TextDecoder;
  try {
    const { ReadableStream } = require("stream/web");
    const stream = new ReadableStream({ start: (controller) => controller.close() });
    await expect(readEvents(stream, jest.fn())).rejects.toThrow("결과를 받기 전에 끊겼어요");
  } finally {
    global.TextDecoder = originalDecoder;
  }
});

test("completed requests are never aborted later", async () => {
  const signal = await withDeadline((s) => Promise.resolve(s), 100, "timeout");
  jest.advanceTimersByTime(200);
  expect(signal.aborted).toBe(false);
});

test("converts a recording to mono 16 kHz WAV without opening audio output", async () => {
  global.TextEncoder = require("util").TextEncoder;
  global.OfflineAudioContext = jest.fn(() => ({
    decodeAudioData: async () => ({ duration: 0.01 }),
    createBufferSource: () => ({ connect() {}, start() {} }),
    startRendering: async () => ({ getChannelData: () => new Float32Array(160) }),
  }));
  const wav = Buffer.from(await encodeRecording({ arrayBuffer: async () => new ArrayBuffer(1) }), "base64");
  expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
  expect(wav.readUInt16LE(22)).toBe(1);
  expect(wav.readUInt32LE(24)).toBe(16000);
  expect(wav.length).toBe(364);
});

test.each([
  ["transcript", true],
  ["transcript", false],
  ["recognizing", false],
  ["saving_transcript", false],
])("recovers the matching saved attempt or reports the last stage (%s, match=%s)", async (stage, match) => {
  const env = process.env;
  const { deviceKey } = require("./loginSession");
  const originalFetch = global.fetch;
  const originalDecoder = global.TextDecoder;
  const originalStream = global.ReadableStream;
  try {
    process.env = { ...env, REACT_APP_SUPABASE_URL: "https://example.test", REACT_APP_SUPABASE_PUBLISHABLE_KEY: "test" };
    let submitAttempt;
    jest.isolateModules(() => {
      submitAttempt = require("./lesson").submitAttempt;
    });
    localStorage.setItem(deviceKey(), "test");
    global.TextDecoder = require("util").TextDecoder;
    global.ReadableStream = require("stream/web").ReadableStream;
    const saved = {
      assignment: "a",
      attempts: [{ question_id: "q", attempt_no: match ? 2 : 1 }],
    };
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      headers: { get: () => "application/x-ndjson" },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(Buffer.from(JSON.stringify({ type: stage, text: "Hello" }) + "\n"));
        },
      }),
    }).mockResolvedValue({ ok: true, json: async () => saved });
    let received;
    const transcript = new Promise((resolve) => { received = resolve; });
    const result = submitAttempt({ assignment: "a", key: "q", number: 2 }, received);
    await transcript;
    if (stage === "transcript") {
      jest.advanceTimersByTime(12000);
      expect(JSON.parse(global.fetch.mock.calls[1][1].body).action).toBe("start");
      if (match) {
        await expect(result).resolves.toEqual(saved);
      } else {
        await new Promise((resolve) => jest.requireActual("timers").setImmediate(resolve));
        jest.advanceTimersByTime(20000);
        await expect(result).rejects.toThrow("응답이 늦어지고 있어요");
      }
    } else {
      jest.advanceTimersByTime(60000);
      await expect(result).rejects.toThrow(stage === "recognizing"
        ? "음성 인식 서버에서 아직 영어 문장을 받지 못했어요."
        : "영어 문장을 저장하는 데 시간이 오래 걸려요.");
      expect(global.fetch).toHaveBeenCalledTimes(1);
    }
    expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    process.env = env;
    localStorage.removeItem(deviceKey());
    global.fetch = originalFetch;
    global.TextDecoder = originalDecoder;
    global.ReadableStream = originalStream;
  }
});
