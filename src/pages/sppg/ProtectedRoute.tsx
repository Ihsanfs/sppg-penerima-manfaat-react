import { getToken } from "@/api";
import { Navigate, Outlet } from "react-router";

export default function ProtectedRoute() {
  if (!getToken()) return <Navigate to="/login" replace />;
  return <Outlet />;
}
