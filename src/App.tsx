import { useState } from "react";
import LoginPage from "./pages/LoginPage";
import ReviewPage from "./pages/ReviewPage";

const LOGIN_STORAGE_KEY = "bcc_review_logged_in";

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(() => localStorage.getItem(LOGIN_STORAGE_KEY) === "true");

  function handleLoginSuccess() {
    localStorage.setItem(LOGIN_STORAGE_KEY, "true");
    setIsLoggedIn(true);
  }

  function handleLogout() {
    localStorage.removeItem(LOGIN_STORAGE_KEY);
    setIsLoggedIn(false);
  }

  if (!isLoggedIn) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return <ReviewPage onLogout={handleLogout} />;
}
