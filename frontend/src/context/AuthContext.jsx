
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
        console.error("Session verification failed:", error);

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
  const register = async (name, email, password) => {
    const response = await API.post("/auth/register", {
      name,
      email,
      password,
    });

    const { token, user } = response.data;

    localStorage.setItem("lifeledger-token", token);
    localStorage.setItem("lifeledger-user", JSON.stringify(user));

    setUser(user);

    return user;
  };

  // LOGOUT
  const logout = () => {
    localStorage.removeItem("lifeledger-token");
    localStorage.removeItem("lifeledger-user");

    setUser(null);
  };

  const value = {
    user,
    loading,
    login,
    register,
    logout,
    isAuthenticated: Boolean(user),
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
