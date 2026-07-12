import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { hasValidLoginSession, saveLoginSession } from "../utils/loginSession";

const SHEET_ID = "1B3EHtBTg-uyolVGvJz0y5sP2Jj2NjGzR0nj17vLRsfY";

const loginFallbackStyles = `
  .login-page {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 40px 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  }
  .login-card {
    width: 100%;
    max-width: 420px;
    padding: 40px 35px;
    border-radius: 22px;
    background: rgba(255, 255, 255, 0.98);
    box-shadow: 0 30px 80px rgba(0, 0, 0, 0.14);
    text-align: center;
  }
  .login-card h2 { margin-bottom: 15px; color: #3b3d8c; font-size: 2rem; }
  .login-card p { margin-bottom: 30px; color: #555; line-height: 1.6; }
  .login-form { display: grid; gap: 16px; text-align: left; }
  .login-form label { color: #4b4f7a; font-size: 0.95rem; font-weight: 600; }
  .login-form input {
    width: 100%; padding: 14px 16px; border: 1px solid #d2d6e6;
    border-radius: 14px; font-size: 1rem; color: #333; outline: none;
  }
  .login-form button {
    width: 100%; padding: 14px 16px; border: 0; border-radius: 14px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: #fff; font-size: 1rem; font-weight: 700; cursor: pointer;
  }
  @media (max-width: 480px) {
    .login-page { padding: 20px 14px; }
    .login-card { padding: 30px 22px; }
  }
`;

const parseCsv = (csvText) => {
  const rows = [];
  let row = [];
  let value = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"' && inQuotes && nextChar === '"') {
      value += '"';
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(value);
      value = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") {
        i += 1;
      }

      row.push(value);
      if (row.some((cell) => cell.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      value = "";
      continue;
    }

    value += char;
  }

  row.push(value);
  if (row.some((cell) => cell.trim() !== "")) {
    rows.push(row);
  }

  return rows;
};

const getLoginUsers = async () => {
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("로그인 정보를 불러오지 못했습니다.");
  }

  const rows = parseCsv(await response.text());
  if (rows.length < 2) {
    return [];
  }

  const headers = rows[0].map((header) => header.trim());
  const classIndex = headers.findIndex((header) => header === "클래스명");
  const nameIndex = headers.findIndex((header) => header === "이름");
  const passwordIndex = headers.findIndex((header) => header === "비밀번호");
  const resolvedClassIndex = classIndex >= 0 ? classIndex : 0;
  const resolvedNameIndex = nameIndex >= 0 ? nameIndex : 0;
  const resolvedPasswordIndex = passwordIndex >= 0 ? passwordIndex : 1;

  return rows.slice(1).map((row) => ({
    className: (row[resolvedClassIndex] || "").trim(),
    name: (row[resolvedNameIndex] || "").trim(),
    password: (row[resolvedPasswordIndex] || "").trim(),
  }));
};

function Login() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  if (hasValidLoginSession()) {
    return <Navigate to="/flashcards" replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const users = await getLoginUsers();
      const matchedUser = users.find(
        (user) => user.name === name.trim() && user.password === password.trim()
      );

      if (!matchedUser) {
        setErrorMessage("아이디 또는 비밀번호가 올바르지 않습니다.");
        return;
      }

      saveLoginSession(matchedUser.name, matchedUser.className);
      navigate("/flashcards");
    } catch (error) {
      console.error("로그인 오류:", error);
      setErrorMessage("로그인 정보를 확인할 수 없습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <style>{loginFallbackStyles}</style>
      <div className="login-card">
        <h2>로그인</h2>
        <p>강의 페이지에 접속하려면 아래에 로그인해주세요.</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="name">아이디</label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="아이디를 입력하세요"
            autoComplete="username"
            required
          />

          <label htmlFor="password">비밀번호</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="비밀번호를 입력하세요"
            autoComplete="current-password"
            required
          />

          {errorMessage && <div className="error-message">{errorMessage}</div>}

          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "확인 중..." : "로그인"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default Login;
