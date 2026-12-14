
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

import API from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Verify saved login session with backend
  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem("lifeledger-token");

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await API.get("/auth/me");

        setUser(response.data.user);

        localStorage.setItem(
          "lifeledger-user",
          JSON.stringify(response.data.user)
        );
      } catch (error) {
        const status = error?.response?.status;
        if (status !== 401 && status !== 403) {
          console.error("Session verification failed:", error);
        }

        try {
          const rawStoredUser = localStorage.getItem("lifeledger-user");
          const storedUserId = rawStoredUser ? JSON.parse(rawStoredUser)?.id : null;
          if (storedUserId) {
            localStorage.removeItem(`lifeledger-user-${storedUserId}-language`);
          }
        } catch {
          // ignore malformed cached user
        }
        localStorage.removeItem("lifeledger-language");
        localStorage.removeItem("lifeledger-token");
        localStorage.removeItem("lifeledger-user");

        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, []);

  // LOGIN
  const login = async (email, password) => {
    const response = await API.post("/auth/login", {
      email,
      password,
    });

    const { token, user } = response.data;

    localStorage.setItem("lifeledger-token", token);
    localStorage.setItem("lifeledger-user", JSON.stringify(user));

    setUser(user);

    return user;
  };

  // REGISTER
  const register = async (name, email, password, lifestyleMode = "individual") => {
    const response = await API.post("/auth/register", {
      name,
      email,
      password,
      lifestyleMode,
    });

    const { token, user } = response.data;

    localStorage.setItem("lifeledger-token", token);
    localStorage.setItem("lifeledger-user", JSON.stringify(user));

    setUser(user);

    return user;
  };

  // 1-CLICK LIVE DEMO LOGIN
  const loginDemo = async (lifestyleMode = "individual") => {
    const response = await API.post("/auth/demo", { lifestyleMode });
    const { token, user: demoUser } = response.data;

    localStorage.setItem("lifeledger-token", token);
    localStorage.setItem("lifeledger-user", JSON.stringify(demoUser));

    setUser(demoUser);
    return demoUser;
  };

  // UPDATE CURRENT USER SESSION
  const updateUser = (updatedUser, newToken) => {
    setUser((previous) => {
      const merged = {
        ...(previous || {}),
        ...updatedUser,
      };
      localStorage.setItem("lifeledger-user", JSON.stringify(merged));
      return merged;
    });

    if (newToken) {
      localStorage.setItem("lifeledger-token", newToken);
    }
  };

  // LOGOUT
  const logout = () => {
    const currentUserId = user?.id;
    localStorage.removeItem("lifeledger-token");
    localStorage.removeItem("lifeledger-user");
    if (currentUserId) {
      localStorage.removeItem(`lifeledger-user-${currentUserId}-transactions`);
      localStorage.removeItem(`lifeledger-user-${currentUserId}-budgets`);
      localStorage.removeItem(`lifeledger-user-${currentUserId}-goals`);
      localStorage.removeItem(`lifeledger-user-${currentUserId}-preferences`);
      localStorage.removeItem(`lifeledger-user-${currentUserId}-language`);
    }
    localStorage.removeItem("lifeledger-language");

    setUser(null);
  };

  const value = {
    user,
    loading,
    login,
    loginDemo,
    register,
    updateUser,
    logout,
    isAuthenticated: Boolean(user),
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
