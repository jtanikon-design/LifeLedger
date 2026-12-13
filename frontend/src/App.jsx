
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";

import Dashboard from "./pages/Dashboard";
import Transactions from "./pages/Transactions";
import Budgets from "./pages/Budgets";
import Analytics from "./pages/Analytics";
import Goals from "./pages/Goals";
import Splits from "./pages/Splits";
import Settings from "./pages/Settings";
import OnboardingSurvey from "./pages/OnboardingSurvey";
import Login from "./pages/Login";
import Register from "./pages/Register";

import { FinanceProvider } from "./context/FinanceContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AiFinanceChatbot from "./components/AiFinanceChatbot";

function ProtectedRoute() {
  const { isAuthenticated, loading, user } = useAuth();

  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-brand-header">
            <span className="bento-brand-word auth-wordmark">
              LifeLedger
              <span className="bento-brand-underline" aria-hidden="true" />
            </span>
          </div>
          <p className="auth-description" style={{ textAlign: "center", marginTop: 18 }}>
            Restoring your session...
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
      <AiFinanceChatbot />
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
    <Routes>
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
        <Route path="/" element={<Dashboard />} />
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
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
