import { useCallback, useEffect, useState } from "react";
import API from "../api/axios";
import { AuthContext } from "./authContextValue";

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    let active = true;
    localStorage.removeItem("userInfo"); // Remove the legacy browser-stored bearer token during the cookie-session migration.
    API.get("/auth/me")
      .then(({ data }) => { if (active) setUser(data); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setIsAuthLoading(false); });
    return () => { active = false; };
  }, []);

  const logout = useCallback(async () => {
    try { await API.post("/auth/logout"); } catch { /* Always clear the local view if the server is unavailable. */ }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, logout, isAuthLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export default AuthProvider;
