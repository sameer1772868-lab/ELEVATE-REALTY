import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ROLE_DESTINATIONS } from "../../config/auth.js";
import "../../styles/login.css";

const API_BASE = import.meta.env.VITE_API_BASE;

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const deniedMessage = location.state?.message || "";

  useEffect(() => {
    if (deniedMessage) return;
    const token = localStorage.getItem("authToken");
    const role = localStorage.getItem("userRole");
    if (token && ROLE_DESTINATIONS[role]) {
      navigate(ROLE_DESTINATIONS[role], { replace: true });
    }
  }, [deniedMessage, navigate]);

  async function submit(event) {
    event.preventDefault();
    setError("");

    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password.trim()) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      let response;
      try {
        response = await fetch(`${API_BASE}/api/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizedEmail, password })
        });
      } catch {
        setError("Server not reachable. Please try again.");
        return;
      }

      if (response.status === 401) {
        setError("Invalid email or password");
        return;
      }

      let data;
      try {
        data = await response.json();
      } catch {
        setError("The server returned an invalid response. Please try again.");
        return;
      }

      if (!response.ok) {
        setError(typeof data?.message === "string" ? data.message : "Unable to sign in right now. Please try again.");
        return;
      }

      if (typeof data?.token !== "string" || !data.token || !ROLE_DESTINATIONS[data.role]) {
        setError("The server returned an invalid sign-in response. Please try again.");
        return;
      }

      try {
        localStorage.setItem("authToken", data.token);
        localStorage.setItem("userRole", data.role);
        localStorage.setItem("user", JSON.stringify({ email: normalizedEmail, role: data.role }));
        localStorage.setItem("activeWorkspace", data.role);
        localStorage.setItem("elevate_session", JSON.stringify({
          email: normalizedEmail,
          role: data.role,
          activeWorkspace: data.role,
          loginAt: Date.now()
        }));
      } catch {
        setError("Unable to save your sign-in session. Please check your browser settings.");
        return;
      }

      navigate(ROLE_DESTINATIONS[data.role], { replace: true });
    } finally {
      setLoading(false);
    }
  }

  return <main className="login-page">
    <div className="login-language" aria-label="Language: English">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
      <span>EN</span><span aria-hidden="true">⌄</span>
    </div>
    <section className="login-card" aria-labelledby="login-heading">
      <Link className="login-card-brand" to="/" aria-label="Elevate Realty home">
        <img className="login-card-logo" src="/elevate-realty-logo-footer.png" alt="Elevate Realty" />
      </Link>
      <div className="login-card-heading">
        <h1 id="login-heading">Welcome back</h1>
        <p>Login to your workspace</p>
      </div>
      <form className="login-form" onSubmit={submit} noValidate>
        <label className="login-field" htmlFor="login-email">Email address</label>
        <div className="login-input-wrap">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
          <input id="login-email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@elevaterealty.in" />
        </div>
        <div className="login-password-heading">
          <label className="login-field" htmlFor="login-password">Password</label>
          <span className="login-forgot">Forgot password?</span>
        </div>
        <div className="login-input-wrap password-wrap">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" /></svg>
          <input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter password" />
          <button className="password-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(previous => !previous)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {!showPassword && <path d="m4 4 16 16" />}
          </svg>
          </button>
        </div>
        <div className="login-remember"><span className="login-checkbox" aria-hidden="true" />Remember me</div>
        <button className="login-submit" type="submit" disabled={loading}>
          <span>{loading ? "Signing in..." : "Login"}</span>
          {!loading && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>}
        </button>
        {(error || deniedMessage) && <p className="login-error" role="alert">{error || deniedMessage}</p>}
      </form>
      <div className="login-card-footer">
        <p>Need help? <span>Contact Support</span></p>
        <div className="login-trust-row">
          <span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>256-bit SSL</span>
          <i aria-hidden="true">•</i>
          <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="9" r="2.3" /></svg>Hyderabad</span>
          <i aria-hidden="true">•</i>
          <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v5c0 5 3.2 8.4 7.5 10 4.3-1.6 7.5-5 7.5-10V6L12 3Z" /><path d="m9 12 2 2 4-4" /></svg>Protected Workspace</span>
        </div>
      </div>
    </section>
    <div className="login-location">Hyderabad</div>
    <footer className="login-page-footer">
      <p>© 2026 Elevate Realty. All rights reserved.</p>
      <div><span>Privacy Policy</span><i aria-hidden="true">|</i><span>Terms of Use</span></div>
    </footer>
  </main>;
}
