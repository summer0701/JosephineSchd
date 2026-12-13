export const LOGIN_USER_KEY = "josephineLoginUser";
export const LOGIN_CLASS_KEY = "josephineLoginClass";
export const LOGIN_EXPIRES_AT_KEY = "josephineLoginExpiresAt";
export const LOGIN_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export const deviceKey = () =>
  "lesson.device." + JSON.stringify([localStorage.getItem(LOGIN_CLASS_KEY), localStorage.getItem(LOGIN_USER_KEY)]);

export const clearLoginSession = () => {
  localStorage.removeItem(deviceKey());
  sessionStorage.removeItem("lesson.student");
  sessionStorage.removeItem("lesson.teacher");
  localStorage.removeItem(LOGIN_USER_KEY);
  localStorage.removeItem(LOGIN_CLASS_KEY);
  localStorage.removeItem(LOGIN_EXPIRES_AT_KEY);
};

export const saveLoginSession = (name, className, now = Date.now()) => {
  localStorage.setItem(LOGIN_USER_KEY, name);
  localStorage.setItem(LOGIN_CLASS_KEY, className || "class1");
  localStorage.setItem(LOGIN_EXPIRES_AT_KEY, String(now + LOGIN_DURATION_MS));
};

export const hasValidLoginSession = (now = Date.now()) => {
  const userName = localStorage.getItem(LOGIN_USER_KEY);
  const expiresAt = Number(localStorage.getItem(LOGIN_EXPIRES_AT_KEY));

  if (userName && Number.isFinite(expiresAt) && expiresAt > now) {
    return true;
  }

  clearLoginSession();
  return false;
};
