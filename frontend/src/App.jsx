
import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";

import { FinanceProvider } from "./context/FinanceContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LanguageProvider, useLanguage } from "./context/LanguageContext";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Transactions = lazy(() => import("./pages/Transactions"));
const Budgets = lazy(() => import("./pages/Budgets"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Goals = lazy(() => import("./pages/Goals"));
const Splits = lazy(() => import("./pages/Splits"));
const Settings = lazy(() => import("./pages/Settings"));
const OnboardingSurvey = lazy(() => import("./pages/OnboardingSurvey"));
const Welcome = lazy(() => import("./pages/Welcome"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const FinanceCoachDrawer = lazy(() => import("./components/FinanceCoachDrawer"));

function RouteFallback() {
  const { t } = useLanguage();

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand-header">
          <span className="bento-brand-word auth-wordmark">
            {t("app.name")}
            <span className="bento-brand-underline" aria-hidden="true" />
          </span>
        </div>
        <p className="auth-description" style={{ textAlign: "center", marginTop: 18 }}>
          {t("app.loadingWorkspace")}
        </p>
      </div>
    </div>
  );
}

function ProtectedRoute() {
  const { isAuthenticated, loading, user } = useAuth();
  const { t } = useLanguage();

  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-brand-header">
            <span className="bento-brand-word auth-wordmark">
              {t("app.name")}
              <span className="bento-brand-underline" aria-hidden="true" />
            </span>
          </div>
          <p className="auth-description" style={{ textAlign: "center", marginTop: 18 }}>
            {t("app.restoringSession")}
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <FinanceProvider key={user?.id}>
      <Outlet />
      <Suspense fallback={null}>
        <FinanceCoachDrawer />
      </Suspense>
    </FinanceProvider>
  );
}

function HomeGate() {
  const { isAuthenticated, loading, user } = useAuth();

  if (loading) {
    return <RouteFallback />;
  }

  if (!isAuthenticated) {
    return <Welcome />;
  }

  return (
    <FinanceProvider key={user?.id}>
      <Dashboard />
      <Suspense fallback={null}>
        <FinanceCoachDrawer />
      </Suspense>
    </FinanceProvider>
  );
}

function PublicRoute({ children }) {
  const { isAuthenticated } = useAuth();

  return isAuthenticated
    ? <Navigate to="/" replace />
    : children;
}

function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<HomeGate />} />
        <Route path="/welcome" element={<Welcome />} />

        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />

        <Route
          path="/register"
          element={
            <PublicRoute>
              <Register />
            </PublicRoute>
          }
        />

        <Route element={<ProtectedRoute />}>
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/splits" element={<Splits />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/onboarding" element={<OnboardingSurvey />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </LanguageProvider>
    </AuthProvider>
  );
}

export default App;
