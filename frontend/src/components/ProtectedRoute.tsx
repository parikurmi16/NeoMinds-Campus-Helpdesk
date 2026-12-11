import { Navigate, Outlet } from "react-router-dom";
import { roleHomePath, useAuth } from "../context/AuthContext";
import { UserOut } from "../services/api";

export function ProtectedRoute({ allowedRoles }: { allowedRoles: UserOut["role"][] }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-background text-light-on-surface-variant font-body text-body-md">
        Verifying session…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={roleHomePath(user.role)} replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-background text-light-on-surface-variant font-body text-body-md">
        Loading…
      </div>
    );
  }

  if (user) {
    return <Navigate to={roleHomePath(user.role)} replace />;
  }

  return <Outlet />;
}
