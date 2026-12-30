import { Navigate, useLocation } from "react-router-dom";

export default function ProtectedRoute({ role, children }) {
  const location = useLocation();
  const token = localStorage.getItem("authToken");
  const userRole = localStorage.getItem("userRole");

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (userRole !== role) {
    return <Navigate to="/login" replace state={{ message: "Access denied for this workspace", from: location.pathname }} />;
  }

  return children;
}
