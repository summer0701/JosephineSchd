import {
  saveLoginSession,
  deviceKey,
  LOGIN_CLASS_KEY,
  LOGIN_USER_KEY,
} from "./loginSession";
const url = process.env.REACT_APP_SUPABASE_URL;
const apikey = process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && apikey);
export const name = () => localStorage.getItem(LOGIN_USER_KEY);
export const studentClass = () => localStorage.getItem(LOGIN_CLASS_KEY);
export const logged = (role = "student") =>
  role === "student"
    ? !!localStorage.getItem(deviceKey())
    : !!sessionStorage.getItem("lesson.teacher");
export const forget = (role) =>
  role === "student"
    ? localStorage.removeItem(deviceKey())
    : sessionStorage.removeItem("lesson.teacher");
export async function loginStudent(name, password) {
  const result = await api("login", { name, password });
  if (!result.device || !result.cls || result.name !== name)
    throw Error("로그인 정보를 확인해 주세요.");
  saveLoginSession(result.name, result.cls);
  localStorage.setItem(deviceKey(), result.device);
}
async function createChallenge() {
  const bytes = crypto.getRandomValues(new Uint8Array(48));
  const verifier = Array.from(bytes, (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const code_challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return { verifier, code_challenge };
}
const verifierKey = "lesson.teacher.pkce";
export async function openTeacherLogin() {
  if (!configured) throw Error("관리자 서버 설정을 확인해 주세요.");
  const { verifier, code_challenge } = await createChallenge();
  sessionStorage.setItem(verifierKey, verifier);
  const target = new URL(url + "/auth/v1/authorize");
  target.search = new URLSearchParams({
    provider: "google",
    prompt: "select_account",
    redirect_to: window.location.origin + process.env.PUBLIC_URL + "/admin",
    code_challenge,
    code_challenge_method: "s256",
  });
  window.location.assign(target.href);
}
export async function finishTeacherLogin() {
  const verifier = sessionStorage.getItem(verifierKey);
  sessionStorage.removeItem(verifierKey);
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  window.history.replaceState(null, "", window.location.pathname);
  if (!code || !verifier) throw Error("Google 로그인을 다시 시작해 주세요.");
  const session = await sign("teacher", {
    auth_code: code,
    code_verifier: verifier,
  });
  const r = await fetch(url + "/functions/v1/lesson", {
    method: "POST",
    headers: {
      apikey,
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify({ action: "admin" }),
  });
  if (!r.ok) throw Error("지정된 관리자 Google 계정만 로그인할 수 있습니다.");
  sessionStorage.setItem("lesson.teacher", JSON.stringify(session));
}
async function sign(role, data) {
  if (!configured) throw Error("회화 서버를 준비 중이에요.");
  const r = await fetch(
    url +
      "/auth/v1/token?grant_type=" +
      (data.auth_code
        ? "pkce"
        : data.refresh_token
          ? "refresh_token"
          : "password"),
    {
      method: "POST",
      headers: { apikey, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    },
  );
  if (!r.ok) {
    forget(role);
    throw Error(
      data.auth_code
        ? "Google 로그인을 다시 시도해 주세요."
        : "회화 계정과 비밀번호를 확인해 주세요.",
    );
  }
  const { access_token, refresh_token, expires_in } = await r.json();
  const session = {
    access_token,
    refresh_token,
    expires: Date.now() + expires_in * 1000,
  };
  if (!data.auth_code)
    sessionStorage.setItem("lesson." + role, JSON.stringify(session));
  return session;
}
const refreshing = {};
class LessonConnectionError extends Error {}
export async function conversationBalance() {
  if (!logged()) return 0;
  const { summary } = await api("stats");
  return summary.balance ?? 0;
}
export async function readEvents(body, onEvent) {
  const reader = body.getReader(),
    decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          throw new LessonConnectionError("서버의 진행 응답을 읽을 수 없어요.");
        }
        if (event.type === "done") return event.data;
        if (event.type === "error") throw Error(event.error);
        onEvent(event);
      }
    }
    throw new LessonConnectionError("서버 연결이 결과를 받기 전에 끊겼어요.");
  } finally {
    reader.releaseLock();
  }
}
export async function withDeadline(task, ms, message) {
  const controller = new AbortController();
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(Error(message));
        controller.abort();
      }, ms);
    });
    return await Promise.race([task(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}
export async function submitAttempt(params, onEvent) {
  const controller = new AbortController();
  const { signal } = controller;
  const timeout = {
    sending: "서버가 답변을 받았는지 확인하지 못했어요.",
    received: "서버가 답변을 받았지만 음성 인식을 준비하는 데 시간이 오래 걸려요.",
    recognizing: "음성 인식 서버에서 아직 영어 문장을 받지 못했어요.",
    saving_transcript: "음성 인식은 끝났지만 영어 문장을 저장하는 데 시간이 오래 걸려요.",
    transcript: "영어 문장은 저장됐지만 피드백 응답이 늦어지고 있어요.",
    feedback: "피드백이 끝까지 도착하지 않았어요.",
    saving: "점수와 피드백을 저장하는 데 시간이 오래 걸려요.",
    saved: "결과는 저장됐지만 화면에 불러오지 못했어요.",
  };
  let stage = "sending";
  const stageLabel = {
    sending: "서버 접수 전",
    received: "음성 인식 준비 중",
    recognizing: "음성 인식 중",
    saving_transcript: "인식한 문장 저장 중",
    transcript: "피드백 대기 중",
    feedback: "피드백 수신 중",
    saving: "점수와 피드백 저장 중",
    saved: "저장한 결과를 불러오는 중",
  };
  let deadline, feedbackDeadline, check;
  try {
    return await new Promise((resolve, reject) => {
      const expire = () => reject(Error(`${timeout[stage]} 잠시 후 다시 시도해 주세요.`));
      deadline = setTimeout(expire, 60000);
      // A saved attempt can be available even if the final stream event is lost.
      async function checkSaved() {
        try {
          const data = await api("start", {}, "student", null, signal);
          if (data.assignment === params.assignment && data.attempts.some(
            (a) => a.question_id === params.key && a.attempt_no === params.number,
          )) {
            resolve(data);
            return;
          }
        } catch {
          // Keep the original stream alive if the status request fails.
        }
        if (!signal.aborted) check = setTimeout(checkSaved, 8000);
      }
      api("attempt", params, "student", (part) => {
        if (Object.hasOwn(timeout, part.type)) stage = part.type;
        if (part.type === "transcript" && check === undefined) {
          check = setTimeout(checkSaved, 12000);
          // Allow for the server's 24-second evaluation timeout and saving.
          feedbackDeadline = setTimeout(expire, 32000);
        }
        onEvent(part);
      }, signal).then(resolve, (error) => {
        if (error instanceof LessonConnectionError) {
          reject(Error(`${stageLabel[stage]} · ${error.message}`));
        } else if (error instanceof TypeError || error.name === "AbortError") {
          reject(Error(`${stageLabel[stage]} · 서버와 연결이 끊겼어요. 인터넷 연결을 확인하고 다시 시도해 주세요.`));
        } else {
          reject(error);
        }
      });
    });
  } finally {
    clearTimeout(deadline);
    clearTimeout(feedbackDeadline);
    clearTimeout(check);
    controller.abort();
  }
}
export async function api(action, params = {}, role = "student", onEvent, signal) {
  if (!configured) throw Error("회화 서버를 준비 중이에요.");
  let s = JSON.parse(sessionStorage.getItem("lesson." + role) || "null");
  const headers = { apikey, "Content-Type": "application/json" };
  if (onEvent && typeof ReadableStream !== "undefined" && typeof TextDecoder !== "undefined")
    headers.Accept = "application/x-ndjson";
  const key = deviceKey();
  const token = localStorage.getItem(key);
  if (role === "student" && !["login", "cards"].includes(action)) {
    if (!token) throw Error("다시 로그인해 주세요.");
    headers.Authorization = "Bearer device." + token;
  } else if (role === "teacher") {
    if (!s) throw Error("회화 계정으로 로그인해 주세요.");
    if (s.expires < Date.now() + 30000) {
      refreshing[role] ??= sign(role, {
        refresh_token: s.refresh_token,
      }).finally(() => delete refreshing[role]);
      s = await refreshing[role];
    }
    headers.Authorization = "Bearer " + s.access_token;
  }
  const r = await fetch(url + "/functions/v1/lesson", {
    method: "POST",
    signal,
    headers,
    body: JSON.stringify({
      action,
      ...(role === "student" && !["login", "cards"].includes(action)
        ? { name: name(), cls: studentClass() }
        : {}),
      ...params,
    }),
  });
  const result =
    onEvent && r.headers.get("content-type")?.includes("application/x-ndjson")
      ? await readEvents(r.body, (event) => {
          if (!signal?.aborted) onEvent(event);
        })
      : await r.json().catch((error) => {
          if (error instanceof SyntaxError && action === "attempt")
            throw new LessonConnectionError(`서버가 처리 결과를 읽을 수 없는 형식으로 보냈어요. (HTTP ${r.status})`);
          throw error;
        });
  if (signal?.aborted) throw Error("요청이 취소됐어요.");
  if (result.relink) {
    if (localStorage.getItem(key) === token) localStorage.removeItem(key);
    throw Error(
      "다른 기기에서 로그인했거나 연결이 만료됐어요. 다시 로그인해 주세요.",
    );
  }
  if (!r.ok) throw Error(result.error || "회화 서버 연결을 확인해 주세요.");
  return result;
}
export function week(offset = 0) {
  const d = new Date(Date.now() + 32400000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + offset * 7);
  return d.toISOString().slice(0, 10);
}
export function period(w) {
  const end = new Date(Date.parse(w) + 518400000).toISOString().slice(0, 10);
  return [w, end].map((x) => x.slice(5).replace("-", ".")).join(" – ");
}
export async function encodeRecording(blob) {
  // Decoding offline avoids waiting for the phone's audio output after recording.
  const context = new OfflineAudioContext(1, 1, 16000);
  const input = await context.decodeAudioData(await blob.arrayBuffer());
  const n = Math.min(480000, Math.ceil(input.duration * 16000));
  const offline = new OfflineAudioContext(1, n, 16000);
  const source = offline.createBufferSource();
  source.buffer = input;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);
  const bytes = new Uint8Array(44 + n * 2),
    v = new DataView(bytes.buffer);
  const label = (offset, x) => bytes.set(new TextEncoder().encode(x), offset);
  label(0, "RIFF");
  v.setUint32(4, 36 + 2 * n, true);
  label(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true);
  v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  label(36, "data");
  v.setUint32(40, n * 2, true);
  samples.forEach((a, i) =>
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a)) * 32767, true),
  );
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(raw);
}
