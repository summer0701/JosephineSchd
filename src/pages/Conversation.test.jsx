import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { Conversation } from "./Conversation";
import { api } from "../utils/lesson";

jest.mock("react-router-dom", () => ({ Link: "a" }), { virtual: true });
jest.mock("../components/Navigation", () => ({}));
jest.mock("../utils/lesson", () => ({
  api: jest.fn(),
  submitAttempt: (params, emit) =>
    require("../utils/lesson").api("attempt", params, "student", emit),
  logged: () => true,
  withDeadline: (task) => task(),
}));
test.each([[1, 90], [2, 95]])("attempt %i with %i points stays on feedback until the student continues", async (number, score) => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const originalRevokeURL = URL.revokeObjectURL;
  const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
  const originalCrypto = global.crypto;
  const scroll = jest.spyOn(window, "scrollTo").mockImplementation(() => {});
  URL.revokeObjectURL = jest.fn();
  HTMLElement.prototype.scrollIntoView = jest.fn();
  global.crypto = { randomUUID: () => "request" };
  const host = document.createElement("div");
  const root = createRoot(host);
  const click = (label) => act(async () => {
    Array.from(host.querySelectorAll("button"))
      .find((button) => button.textContent.includes(label)).click();
  });
  const question = { key: "q", english: "What did you do?" };
  const nextQuestion = { key: "next", english: "What did you eat?" };
  const questions = number === 1 ? [question, nextQuestion] : [question];
  const prior = number === 1 ? [] : [{
    question_id: "q", attempt_no: 1, transcript: "I go.", result: {},
  }];
  api.mockImplementation((action) => {
    if (action === "start") return {
      questions: [{ ...question, pending: true }, ...questions.slice(1)],
      attempts: prior,
      done: [],
    };
    if (action === "attempt") return {
      questions: [{ ...question, passed: true }, ...questions.slice(1)],
      attempts: [...prior, {
        question_id: "q", attempt_no: number, transcript: "I went home.",
        result: {
          score: { total: score, grammar: 40, relevance: 40, detail: score - 80 },
          strength_ko: "과거형을 정확하게 썼어요.",
          feedback_ko: "무엇을 했는지 분명하게 답했어요.",
          grammar_ok: true,
          upgrade_en: "I went home after school.",
          upgrade_ko: "학교가 끝나고 집에 갔어요.",
        },
      }],
      done: ["q"],
      coins: 4,
    };
    throw Error("audio unavailable");
  });
  try {
    await act(async () => root.render(<Conversation />));
    await click("이어하기");
    await click("피드백 다시 받기");
    expect(host.textContent).toContain(question.english);
    expect(host.querySelector(".answer-score").textContent).toContain(`${score}점`);
    expect(host.textContent).toContain("과거형을 정확하게 썼어요.");
    expect(host.textContent).toContain("무엇을 했는지 분명하게 답했어요.");
    expect(host.textContent).toContain("I went home after school.");
    expect(host.textContent).not.toContain("● 녹음");
    expect(host.textContent).not.toContain("모범답안 보기");
    if (number === 1) {
      expect(host.textContent).not.toContain(nextQuestion.english);
      expect(api).not.toHaveBeenCalledWith("audio", expect.objectContaining({
        key: nextQuestion.key,
      }), "student", null, undefined);
      await click("다음 문제");
      expect(host.textContent).toContain(nextQuestion.english);
      expect(api).toHaveBeenCalledWith("audio", expect.objectContaining({
        key: nextQuestion.key, answer: false,
      }), "student", null, undefined);
    } else {
      expect(host.textContent).not.toContain("1문제를 모두 마쳤어요");
      await click("결과 보기");
      expect(host.textContent).toContain("1문제를 모두 마쳤어요");
      expect(host.textContent).toContain("4코인");
      await click("표현 다시 보기");
      expect(host.textContent).not.toContain("● 녹음");
      expect(host.textContent).not.toContain("모범답안");
    }
  } finally {
    await act(async () => root.unmount());
    URL.revokeObjectURL = originalRevokeURL;
    HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    global.crypto = originalCrypto;
    scroll.mockRestore();
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test("second transcript and feedback stay visible through interruption, retry and reveal", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.scrollTo = jest.fn();
  URL.revokeObjectURL = jest.fn();
  const scroll = HTMLElement.prototype.scrollIntoView = jest.fn();
  global.crypto = { randomUUID: () => "request" };
  const host = document.createElement("div");
  const root = createRoot(host);
  const click = (text) => act(async () => {
    Array.from(host.querySelectorAll("button"))
      .find((button) => button.textContent.includes(text)).click();
  });
  const first = {
    question_id: "q", attempt_no: 1, transcript: "I go.",
    result: { strength_ko: "잘했어요", feedback_ko: "어제 일을 말해 봐요." },
  };
  const second = {
    question_id: "q", attempt_no: 2, transcript: "I went.",
    result: { strength_ko: "좋아요", feedback_ko: "과거형을 잘 썼어요." },
  };
  const question = { key: "q", english: "What did you do?" };
  const saved = {
    questions: [{ ...question, answer: "I went home." }],
    attempts: [first, second], done: [],
  };
  let emit, finish, interrupt;
  api.mockImplementation((action, params, role, onEvent) => {
    if (action === "start") return {
      questions: [{ ...question, pending: true }], attempts: [first], done: [],
    };
    if (action === "attempt") {
      emit = onEvent;
      return new Promise((resolve, reject) => {
        finish = resolve;
        interrupt = reject;
      });
    }
    if (action === "reveal") return { ...saved, done: ["q"] };
    throw Error("audio unavailable");
  });
  try {
    await act(async () => root.render(<Conversation />));
    await click("이어하기");
    await click("피드백 다시 받기");
    for (const [type, message] of [
      ["received", "서버가 답변을 받아 처리 준비 중이에요"],
      ["recognizing", "음성 인식 서버가 영어 문장을 확인하고 있어요"],
      ["saving_transcript", "인식한 영어 문장을 저장하고 있어요"],
    ]) {
      await act(async () => emit({ type }));
      expect(host.querySelector('[role="status"]').textContent).toContain(message);
      expect(host.querySelector('.waiting-spinner')).not.toBeNull();
      expect(host.querySelectorAll(".mine")).toHaveLength(1);
    }
    await act(async () => emit({ type: "transcript", text: second.transcript }));
    const answer = host.querySelectorAll(".mine")[1];
    expect(answer.querySelector('[lang="en"]').textContent).toBe(second.transcript);
    expect(scroll.mock.instances.at(-1)).toBe(answer);
    const progress = () => host.querySelector(".feedback-progress")?.textContent;
    expect(progress()).toContain("AI 2/4");
    expect(progress()).toContain("문법과 표현");
    expect(host.querySelector('.waiting-spinner')).toBeNull();
    await act(async () => emit({ type: "feedback", feedback_ko: "과거형을" }));
    expect(progress()).toContain("피드백을 작성");
    const failureMessage = "피드백 서비스 사용 한도에 도달했어요. (HTTP 429)";
    await act(async () => interrupt(Error(failureMessage)));
    expect(progress()).toBeUndefined();
    expect(host.textContent).toContain("과거형을");
    expect(host.textContent).toContain("끝까지 받지 못했어요");
    expect(host.textContent).toContain(failureMessage);
    expect(host.querySelector('.waiting-spinner')).toBeNull();
    await click("피드백 다시 받기");
    await act(async () => emit({ type: "transcript", text: second.transcript }));
    await act(async () => emit({ type: "saving" }));
    expect(progress()).toContain("AI 3/4");
    expect(progress()).toContain("저장하고 있어요");
    await act(async () => emit({ type: "saved" }));
    expect(progress()).toContain("AI 4/4");
    expect(progress()).toContain("결과를 불러오고 있어요");
    expect(host.textContent).toContain("과거형을");
    await act(async () => finish(saved));
    expect(progress()).toBeUndefined();
    await click("모범답안 보기");
    expect(host.querySelectorAll(".mine")).toHaveLength(2);
    expect(host.querySelectorAll(".mine")[1]).toBe(answer);
    expect(answer.nextElementSibling.textContent).toContain(second.result.feedback_ko);
    expect(host.textContent).toContain(first.result.feedback_ko);
    expect(host.textContent).toContain("I went home.");
  } finally {
    act(() => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
    delete HTMLElement.prototype.scrollIntoView;
    delete global.crypto;
    delete URL.revokeObjectURL;
  }
});

test("recording can be retried after a microphone or recorder failure", async () => {
  const originalDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
  const originalRecorder = window.MediaRecorder;
  const originalCreateURL = URL.createObjectURL;
  const originalRevokeURL = URL.revokeObjectURL;
  const releaseMic = jest.fn();
  const stream = { getTracks: () => [{ stop: releaseMic }] };
  const getUserMedia = jest.fn().mockResolvedValue(stream);
  let recorder;
  let failToStart = false;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  URL.revokeObjectURL = jest.fn();
  URL.createObjectURL = jest.fn(() => "blob:recording");
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  window.MediaRecorder = class {
    constructor(source) {
      this.stream = source;
      recorder = this;
    }
    start() {
      if (failToStart) throw Error("recorder unavailable");
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.onstop();
    }
  };
  api.mockImplementation((action) => {
    if (action === "start") return {
      questions: [{ key: "q", english: "What did you do?" }], attempts: [], done: [],
    };
    throw Error("audio unavailable");
  });
  const scroll = jest.spyOn(window, "scrollTo").mockImplementation(() => {});
  const host = document.createElement("div");
  const root = createRoot(host);
  const click = (label) => act(async () => {
    Array.from(host.querySelectorAll("button"))
      .find((button) => button.textContent.includes(label)).click();
  });
  try {
    await act(async () => root.render(<Conversation />));
    await click("이어하기");
    getUserMedia.mockRejectedValueOnce(Error("permission denied"));
    await click("● 녹음");
    expect(recorder).toBeUndefined();
    failToStart = true;
    await click("● 녹음");
    expect(releaseMic).toHaveBeenCalledTimes(1);
    failToStart = false;
    await click("● 녹음");
    expect(recorder.state).toBe("recording");
    expect(recorder.onstart).toBeUndefined();
    await click("■ 정지");
    expect(releaseMic).toHaveBeenCalledTimes(2);
    expect(host.querySelector('audio[src="blob:recording"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    if (originalDevices) Object.defineProperty(navigator, "mediaDevices", originalDevices);
    else delete navigator.mediaDevices;
    window.MediaRecorder = originalRecorder;
    URL.revokeObjectURL = originalRevokeURL;
    URL.createObjectURL = originalCreateURL;
    scroll.mockRestore();
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
