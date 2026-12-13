import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { hasValidLoginSession } from "../utils/loginSession";

import { loginStudent } from "../utils/lesson";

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
  .login-preview-link {
    display: inline-block;
    margin-top: 20px;
    color: #54369e;
    text-underline-offset: 4px;
  }
  @media (max-width: 480px) {
    .login-page { padding: 20px 14px; }
    .login-card { padding: 30px 22px; }
  }
`;

function Login() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  if (hasValidLoginSession()) {
    return <Navigate to="/home" replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      await loginStudent(name.trim(), password.trim());
      navigate("/home");
    } catch (error) {
      setErrorMessage(error.message || "잠시 후 다시 시도해 주세요.");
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
        {process.env.NODE_ENV === "development" && (
          <Link className="login-preview-link" to="/recording-preview">
            녹음 플레이어 미리보기
          </Link>
        )}
      </div>
    </div>
  );
}

export default Login;
