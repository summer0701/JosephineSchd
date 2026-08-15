export const FLASHCARD_VOICE_FLOW_STATES = {
  IDLE: "idle",
  TTS: "tts",
  WAITING: "waiting",
  STT_STARTING: "stt-starting",
  LISTENING: "listening",
  ERROR: "error",
};

const AUTO_VOICE_PHASES = new Set(["t1", "t2-repeat", "t2-translate"]);

export const isAutoVoicePhase = (phase) => AUTO_VOICE_PHASES.has(phase);

export const isVoiceFlowStarting = (flowState) =>
  [
    FLASHCARD_VOICE_FLOW_STATES.TTS,
    FLASHCARD_VOICE_FLOW_STATES.WAITING,
    FLASHCARD_VOICE_FLOW_STATES.STT_STARTING,
  ].includes(flowState);

export const createAutoVoiceCallbacks = ({
  isActive,
  onTtsStarted,
  onTtsUnsupported,
  onTtsFinished,
  onStartStt,
}) => ({
  onStart: () => {
    if (isActive()) {
      onTtsStarted();
    }
  },
  onUnsupported: () => {
    if (isActive()) {
      onTtsUnsupported();
    }
  },
  onDone: () => {
    if (!isActive()) {
      return;
    }

    onTtsFinished();
    onStartStt();
  },
});

export const shouldAutoStartCardVoice = ({
  card,
  hasStarted,
  partCheckpoint,
  isCompleted,
  isLoading,
  isRecording,
  isPlayingRecording,
  startedCardIds,
}) =>
  Boolean(
    card &&
      hasStarted &&
      !partCheckpoint &&
      !isCompleted &&
      !isLoading &&
      !isRecording &&
      !isPlayingRecording &&
      isAutoVoicePhase(card.phase) &&
      !startedCardIds.has(card.id)
  );
