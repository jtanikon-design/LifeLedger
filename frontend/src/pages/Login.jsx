import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { translateAuthError } from "../utils/localeFormat";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LANGUAGE_CODES = ["en-IN", "te-IN", "hi-IN"];

function Login() {
  const { login, loginDemo } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError(t("auth.errors.missingCredentials"));
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError(t("auth.errors.invalidEmail"));
      return;
    }

    setLoading(true);

    try {
      await login(trimmedEmail, password);
      navigate("/");
    } catch (err) {
      setError(
        translateAuthError(err.response?.data?.message, "auth.errors.loginFailed", t)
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
        translateAuthError(err.response?.data?.message, "auth.errors.demoFailed", t)
      );
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div
          className="auth-lang-bar"
          role="group"
          aria-label={t("auth.languageSelectorLabel")}
        >
          {LANGUAGE_CODES.map((code) => (
            <button
              key={code}
              type="button"
              className={`auth-lang-btn ${language === code ? "active" : ""}`}
              aria-pressed={language === code}
              onClick={() => setLanguage(code)}
            >
              {t(`onboarding.languageOptions.${code}`)}
            </button>
          ))}
        </div>

        <div className="auth-brand-header">
          <Link to="/" className="auth-brand-link" aria-label={t("auth.backToOverview")}>
            <span className="bento-brand-word auth-wordmark">
              {t("app.name")}
              <span className="bento-brand-underline" aria-hidden="true" />
            </span>
          </Link>
          <p className="auth-subtitle">{t("auth.loginBrandSubtitle")}</p>
        </div>

        <div className="auth-divider" />

        <h2>{t("auth.loginTitle")}</h2>
        <p className="auth-description">{t("auth.loginDescription")}</p>

        <form onSubmit={handleLogin} noValidate>
          <label htmlFor="login-email">{t("auth.email")}</label>
          <div className="auth-input">
            <Mail size={18} aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <label htmlFor="login-password">{t("auth.password")}</label>
          <div className="auth-input">
            <Lock size={18} aria-hidden="true" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              placeholder={t("auth.passwordPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <EyeOff size={17} aria-hidden="true" />
              ) : (
                <Eye size={17} aria-hidden="true" />
              )}
            </button>
          </div>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading || demoLoading}>
            {loading ? t("auth.signingIn") : t("auth.signIn")}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>

        <div className="auth-or-row">
          <span />
          <small>{t("auth.orExploreInstantly")}</small>
          <span />
        </div>

        <button
          type="button"
          className="auth-demo-btn"
          onClick={handleDemoLogin}
          disabled={loading || demoLoading}
        >
          <Sparkles size={16} aria-hidden="true" />
          {demoLoading ? t("auth.preparingDemo") : t("auth.tryLiveDemoNoSignUp")}
        </button>
        <p className="auth-demo-caption">{t("auth.demoCaption")}</p>

        <p className="auth-footer">
          {t("auth.newToLifeLedger")}{" "}
          <Link to="/register">{t("auth.createAnAccount")}</Link>
        </p>
      </div>
    </div>
  );
}

export default Login;
