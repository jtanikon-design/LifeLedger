import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowRight, Mail, Lock, User, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";

function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await register(name, email, password, "individual");
      navigate("/onboarding");
    } catch (err) {
      setError(
        err.response?.data?.message || "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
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
          <p className="auth-subtitle">Adaptive personal &amp; group finance</p>
        </div>

        <div className="auth-divider" />

        <h2>Create your account</h2>
        <p className="auth-description">
          Right after sign-up, a quick 20-second check will tailor your dashboard, categories, and tools automatically.
        </p>

        <form onSubmit={handleRegister}>
          <label htmlFor="register-name">Full name</label>
          <div className="auth-input">
            <User size={18} />
            <input
              id="register-name"
              type="text"
              placeholder="Enter your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <label htmlFor="register-email">Email address</label>
          <div className="auth-input">
            <Mail size={18} />
            <input
              id="register-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <label htmlFor="register-password">Password</label>
          <div className="auth-input">
            <Lock size={18} />
            <input
              id="register-password"
              type="password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" disabled={loading}>
            <Sparkles size={16} />
            {loading ? "Creating account..." : "Continue to Personalize"}
            <ArrowRight size={17} />
          </button>
        </form>

        <p className="auth-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}

export default Register;
