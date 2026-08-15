import {
  FLASHCARD_VOICE_FLOW_STATES,
  isAutoVoicePhase,
  isVoiceFlowStarting,
  shouldAutoStartCardVoice,
} from "./flashcardVoiceFlow";

describe("flashcard voice flow", () => {
  it("includes T1 and both T2 phases in the automatic voice scenario", () => {
    expect(isAutoVoicePhase("t1")).toBe(true);
    expect(isAutoVoicePhase("t2-repeat")).toBe(true);
    expect(isAutoVoicePhase("t2-translate")).toBe(true);
  });

  it("marks TTS, waiting, and STT initialization as busy", () => {
    expect(isVoiceFlowStarting(FLASHCARD_VOICE_FLOW_STATES.TTS)).toBe(true);
    expect(isVoiceFlowStarting(FLASHCARD_VOICE_FLOW_STATES.WAITING)).toBe(true);
    expect(isVoiceFlowStarting(FLASHCARD_VOICE_FLOW_STATES.STT_STARTING)).toBe(true);
    expect(isVoiceFlowStarting(FLASHCARD_VOICE_FLOW_STATES.LISTENING)).toBe(false);
  });

  it("starts one eligible card only once", () => {
    const card = { id: "t1-card", phase: "t1" };
    const startedCardIds = new Set();
    const base = {
      card,
      hasStarted: true,
      partCheckpoint: null,
      isCompleted: false,
      isLoading: false,
      isRecording: false,
      isPlayingRecording: false,
      startedCardIds,
    };

    expect(shouldAutoStartCardVoice(base)).toBe(true);
    startedCardIds.add(card.id);
    expect(shouldAutoStartCardVoice(base)).toBe(false);
  });
});
