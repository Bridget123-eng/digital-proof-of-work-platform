import { useContext } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { AuthContext } from "../context/authContextValue";

const normalizeRole = (role) => (role === "administrator" ? "admin" : role === "verifier" ? "reviewer" : role);

function ProtectedRoute({ children, allowedRoles = [] }) {
  const location = useLocation();
  const { user, isAuthLoading } = useContext(AuthContext);
  const normalizedUserRole = normalizeRole(user?.role);
  const normalizedAllowedRoles = allowedRoles.map(normalizeRole);

  if (isAuthLoading) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">Checking your session…</main>;
  }

  if (!user || user.status === "suspended") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (normalizedAllowedRoles.length > 0 && !normalizedAllowedRoles.includes(normalizedUserRole)) {
    return <Navigate to="/dashboard" replace state={{ message: "You do not have permission to view that page." }} />;
  }

  return children;
}

export default ProtectedRoute;
