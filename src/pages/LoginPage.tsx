import { FormEvent, useState } from "react";

interface LoginPageProps {
  onLoginSuccess: () => void;
}

const USERNAME = "admin";
const PASSWORD = "admin123";

export default function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (username === USERNAME && password === PASSWORD) {
      setError("");
      onLoginSuccess();
      return;
    }

    setError("用户名或密码错误");
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <div>
          <h1>贝尔格莱德中国文化中心文稿智能审校系统</h1>
          <p>仅供内部文稿审校使用</p>
        </div>

        <label>
          <span>用户名</span>
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            placeholder="请输入用户名"
          />
        </label>

        <label>
          <span>密码</span>
          <input
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            placeholder="请输入密码"
            type="password"
          />
        </label>

        {error ? <div className="login-error">{error}</div> : null}

        <button className="primary-button" type="submit">
          登录
        </button>
      </form>
    </main>
  );
}
