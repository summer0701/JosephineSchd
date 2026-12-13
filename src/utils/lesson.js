import { LOGIN_CLASS_KEY, LOGIN_USER_KEY } from "./loginSession";
const url = process.env.REACT_APP_SUPABASE_URL;
const apikey = process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && apikey);
export const name = () => localStorage.getItem(LOGIN_USER_KEY);
export const studentClass = () => localStorage.getItem(LOGIN_CLASS_KEY);
export const logged = (role = "student") =>
  !!sessionStorage.getItem("lesson." + role);
export const forget = (role) => sessionStorage.removeItem("lesson." + role);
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
export async function signup(email, password) {
  const { code_challenge } = await createChallenge();
  const r = await fetch(url + "/auth/v1/signup", {
    method: "POST",
    headers: { apikey, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      code_challenge,
      code_challenge_method: "s256",
    }),
  });
  if (!r.ok)
    throw Error(
      r.status === 429
        ? "메일 요청이 많아요. 잠시 후 다시 시도해 주세요."
        : "가입하지 못했어요. 이메일과 비밀번호를 확인하거나 기존 계정으로 로그인해 주세요.",
    );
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
export async function login(role, email, password, code) {
  await sign(role, { email, password });
  try {
    if (code) await api("link", { code });
    await api(role === "student" ? "stats" : "admin", {}, role);
  } catch (e) {
    forget(role);
    throw e;
  }
}
const refreshing = {};
export async function api(action, params = {}, role = "student") {
  if (!configured) throw Error("회화 서버를 준비 중이에요.");
  let s = JSON.parse(sessionStorage.getItem("lesson." + role) || "null");
  const headers = { apikey, "Content-Type": "application/json" };
  if (action !== "cards") {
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
    headers,
    body: JSON.stringify({
      action,
      ...(role === "student" && action !== "cards"
        ? { name: name(), cls: studentClass() }
        : {}),
      ...params,
    }),
  });
  const result = await r.json();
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
  const context = new AudioContext();
  try {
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
  } finally {
    await context.close();
  }
}
