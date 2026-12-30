import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import ProtectedRoute from "../components/auth/ProtectedRoute.jsx";

const Home = lazy(() => import("../pages/home/Home.jsx"));
const Properties = lazy(() => import("../pages/properties/Properties.jsx"));
const PropertyDetailsPage = lazy(() => import("../pages/properties/PropertyDetailsPage.jsx"));
const Rent = lazy(() => import("../pages/rent/Rent.jsx"));
const Sell = lazy(() => import("../pages/sell/Sell.jsx"));
const Organization = lazy(() => import("../pages/organization/Organization.jsx"));
const Admin = lazy(() => import("../pages/admin/AdminDashboard.jsx"));
const Sales = lazy(() => import("../pages/sales/Sales.jsx"));
const Login = lazy(() => import("../pages/auth/Login.jsx"));
const Register = lazy(() => import("../pages/auth/Register.jsx"));
const NotFound = lazy(() => import("../pages/not-found/NotFound.jsx"));

function Loading() {
  return <div className="route-loading">Loading...</div>;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/properties" element={<Properties />} />
        <Route path="/property/:id" element={<PropertyDetailsPage />} />
        <Route path="/rent" element={<Rent />} />
        <Route path="/sell" element={<Sell />} />
        <Route path="/organisation" element={<ProtectedRoute role="organisation"><Organization /></ProtectedRoute>} />
        <Route path="/organisation/*" element={<ProtectedRoute role="organisation"><Organization /></ProtectedRoute>} />
        <Route path="/organization" element={<ProtectedRoute role="organization"><Organization /></ProtectedRoute>} />
        <Route path="/organization/*" element={<ProtectedRoute role="organization"><Organization /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute role="admin"><Admin /></ProtectedRoute>} />
        <Route path="/admin/*" element={<ProtectedRoute role="admin"><Admin /></ProtectedRoute>} />
        <Route path="/sales" element={<ProtectedRoute role="sales"><Sales /></ProtectedRoute>} />
        <Route path="/sales/*" element={<ProtectedRoute role="sales"><Sales /></ProtectedRoute>} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route path="/index.html" element={<Home />} />
        <Route path="/properties.html" element={<Properties />} />
        <Route path="/property.html" element={<PropertyDetailsPage />} />
        <Route path="/rent.html" element={<Rent />} />
        <Route path="/sell.html" element={<Sell />} />
        <Route path="/organisation.html" element={<ProtectedRoute role="organisation"><Organization /></ProtectedRoute>} />
        <Route path="/organization.html" element={<ProtectedRoute role="organization"><Organization /></ProtectedRoute>} />
        <Route path="/admin.html" element={<ProtectedRoute role="admin"><Admin /></ProtectedRoute>} />
        <Route path="/sales.html" element={<ProtectedRoute role="sales"><Sales /></ProtectedRoute>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
