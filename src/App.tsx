import AppLayout from "@/components/layout/app-layout";
import Beneficiaries from "@/pages/sppg/Beneficiaries";
import Categories from "@/pages/sppg/Categories";
import Dashboard from "@/pages/sppg/Dashboard";
import Gis from "@/pages/sppg/Gis";
import Institutions from "@/pages/sppg/Institutions";
import Login from "@/pages/sppg/Login";
import NotFound from "@/pages/sppg/NotFound";
import ProtectedRoute from "@/pages/sppg/ProtectedRoute";
import PublicDashboard from "@/pages/sppg/PublicDashboard";
import Reports from "@/pages/sppg/Reports";
import { Route, Routes } from "react-router";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PublicDashboard />} />
      <Route path="/login" element={<Login />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/admin" element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="beneficiaries" element={<Beneficiaries />} />
          <Route path="institutions" element={<Institutions />} />
          <Route path="categories" element={<Categories />} />
          <Route path="reports" element={<Reports />} />
          <Route path="gis" element={<Gis />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
