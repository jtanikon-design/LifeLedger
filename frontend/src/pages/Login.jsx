import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowRight, Mail, Lock, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";

function Login() {
  const { login, loginDemo } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(email, password);
      navigate("/");
    } catch (err) {
      setError(
        err.response?.data?.message || "Sign in failed. Please check your credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError("");
    setDemoLoading(true);

    try {
      await loginDemo("individual");
      navigate("/");
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to launch demo workspace right now."
      );
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand-header">
          <Link to="/" className="auth-brand-link" aria-label="Back to LifeLedger overview">
            <span className="bento-brand-word auth-wordmark">
              LifeLedger
              <span className="bento-brand-underline" aria-hidden="true" />
            </span>
          </Link>
          <p className="auth-subtitle">Personal &amp; group finance workspace</p>
        </div>

        <div className="auth-divider" />

        <h2>Welcome back</h2>
        <p className="auth-description">
          Sign in to view your balance, budgets, and savings goals.
        </p>

        <form onSubmit={handleLogin}>
          <label htmlFor="login-email">Email address</label>
          <div className="auth-input">
            <Mail size={18} />
            <input
              id="login-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <label htmlFor="login-password">Password</label>
          <div className="auth-input">
            <Lock size={18} />
            <input
              id="login-password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" disabled={loading || demoLoading}>
            {loading ? "Signing in..." : "Sign in"}
            <ArrowRight size={17} />
          </button>
        </form>

        <div className="auth-or-row">
          <span />
          <small>or explore instantly</small>
          <span />
        </div>

        <button
          type="button"
          className="auth-demo-btn"
          onClick={handleDemoLogin}
          disabled={loading || demoLoading}
        >
          <Sparkles size={16} />
          {demoLoading ? "Preparing 6-month portfolio..." : "Try Live Demo (No Sign-Up)"}
        </button>
        <p className="auth-demo-caption">
          Pre-loads 6 months of transactions, budgets, goals &amp; group splits.
        </p>

        <p className="auth-footer">
          New to LifeLedger? <Link to="/register">Create an account</Link>
        </p>
      </div>
    </div>
  );
}

export default Login;

