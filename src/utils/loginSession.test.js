import {
  clearLoginSession,
  hasValidLoginSession,
  LOGIN_CLASS_KEY,
  LOGIN_DURATION_MS,
  LOGIN_EXPIRES_AT_KEY,
  LOGIN_USER_KEY,
  saveLoginSession,
} from "./loginSession";

describe("loginSession", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("stores a login session for 30 days", () => {
    const now = 1_000_000;

    saveLoginSession("student", "class1", now);

    expect(localStorage.getItem(LOGIN_USER_KEY)).toBe("student");
    expect(localStorage.getItem(LOGIN_CLASS_KEY)).toBe("class1");
    expect(localStorage.getItem(LOGIN_EXPIRES_AT_KEY)).toBe(String(now + LOGIN_DURATION_MS));
    expect(hasValidLoginSession(now + LOGIN_DURATION_MS - 1)).toBe(true);
  });

  test("clears expired login sessions", () => {
    saveLoginSession("student", "class1", 1_000_000);

    expect(hasValidLoginSession(1_000_000 + LOGIN_DURATION_MS)).toBe(false);
    expect(localStorage.getItem(LOGIN_USER_KEY)).toBeNull();
  });

  test("clears every login value on logout", () => {
    saveLoginSession("student", "class1", 1_000_000);

    clearLoginSession();

    expect(localStorage.getItem(LOGIN_USER_KEY)).toBeNull();
    expect(localStorage.getItem(LOGIN_CLASS_KEY)).toBeNull();
    expect(localStorage.getItem(LOGIN_EXPIRES_AT_KEY)).toBeNull();
  });
});
