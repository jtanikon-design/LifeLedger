import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Sparkles, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { translateAuthError } from "../utils/localeFormat";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LANGUAGE_CODES = ["en-IN", "te-IN", "hi-IN"];

function Register() {
  const { register } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName || !trimmedEmail || !password) {
      setError(t("auth.errors.allFieldsRequired"));
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError(t("auth.errors.invalidEmail"));
      return;
    }
    if (password.length < 8) {
      setError(t("auth.errors.passwordTooShort"));
      return;
    }
    if (password.length > 72) {
      setError(t("auth.errors.passwordLengthRange"));
      return;
    }

    setLoading(true);

    try {
      await register(trimmedName, trimmedEmail, password, "individual");
      navigate("/onboarding");
    } catch (err) {
      setError(
        translateAuthError(err.response?.data?.message, "auth.errors.registerFailed", t)
      );
    } finally {
      setLoading(false);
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
          <p className="auth-subtitle">{t("auth.registerBrandSubtitle")}</p>
        </div>

        <div className="auth-divider" />

        <h2>{t("auth.registerTitle")}</h2>
        <p className="auth-description">{t("auth.registerDescription")}</p>

        <form onSubmit={handleRegister} noValidate>
          <label htmlFor="register-name">{t("auth.fullName")}</label>
          <div className="auth-input">
            <User size={18} aria-hidden="true" />
            <input
              id="register-name"
              type="text"
              placeholder={t("auth.fullNamePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </div>

          <label htmlFor="register-email">{t("auth.email")}</label>
          <div className="auth-input">
            <Mail size={18} aria-hidden="true" />
            <input
              id="register-email"
              type="email"
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <label htmlFor="register-password">{t("auth.password")}</label>
          <div className="auth-input">
            <Lock size={18} aria-hidden="true" />
            <input
              id="register-password"
              type={showPassword ? "text" : "password"}
              placeholder={t("auth.passwordMinLengthPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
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

          <button type="submit" disabled={loading}>
            <Sparkles size={16} aria-hidden="true" />
            {loading ? t("auth.creatingAccount") : t("auth.continueToPersonalize")}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>

        <p className="auth-footer">
          {t("auth.haveAccount")} <Link to="/login">{t("auth.signIn")}</Link>
        </p>
      </div>
    </div>
  );
}

export default Register;
