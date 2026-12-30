import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";

const AdminDashboard = lazy(() => import("./dashboard/AdminDashboard.jsx"));
const OrganizationDashboard = lazy(() => import("./dashboard/OrganizationDashboard.jsx"));
const SalesDashboard = lazy(() => import("./dashboard/SalesDashboard.jsx"));

export default function DashboardPortal({ page }) {
  const navigate = useNavigate();
  const [user] = useState({ name: "Elevate Admin", dashboardAccess: ["admin", "organization", "sales"] });

  const storedWorkspace = localStorage.getItem("activeWorkspace");
  const activeWorkspace = ["admin", "sales", "organization", "organisation"].includes(storedWorkspace) ? storedWorkspace : page;
  const Dashboard = activeWorkspace === "admin" ? AdminDashboard : ["organization", "organisation"].includes(activeWorkspace) ? OrganizationDashboard : SalesDashboard;
  const currentRole = activeWorkspace;
  const logout = () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("userRole");
    localStorage.removeItem("user");
    localStorage.removeItem("elevate_session");
    localStorage.removeItem("activeWorkspace");
    navigate("/login", { replace: true });
  };
  const switchWorkspace = role => {
    localStorage.setItem("activeWorkspace", role);
    const session = JSON.parse(localStorage.getItem("elevate_session") || "null");
    if (session) {
      localStorage.setItem("elevate_session", JSON.stringify({ ...session, activeWorkspace: role }));
    }
    navigate(role === "admin" ? "/admin" : role === "organisation" ? "/organisation" : role === "organization" ? "/organization" : "/sales", { replace: true });
  };
  return <Suspense fallback={<div className="dashboard-auth-loading">Loading dashboard…</div>}>
    <Dashboard onLogout={logout} onSwitchWorkspace={switchWorkspace} currentRole={currentRole} />
  </Suspense>;
}
