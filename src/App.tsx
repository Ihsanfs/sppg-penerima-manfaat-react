import AppLayout from "@/components/layout/app-layout";
import AuditLogs from "@/pages/sppg/AuditLogs";
import Beneficiaries from "@/pages/sppg/Beneficiaries";
import BeneficiaryHistory from "@/pages/sppg/BeneficiaryHistory";
import Categories from "@/pages/sppg/Categories";
import Dashboard from "@/pages/sppg/Dashboard";
import DataPenerimaManfaat from "@/pages/sppg/DataPenerimaManfaat";
import Gis from "@/pages/sppg/Gis";
import ImporEkspor from "@/pages/sppg/ImporEkspor";
import Institutions from "@/pages/sppg/Institutions";
import LaporanMingguan from "@/pages/sppg/LaporanMingguan";
import Login from "@/pages/sppg/Login";
import ManualBook from "@/pages/sppg/ManualBook";
import NotFound from "@/pages/sppg/NotFound";
import ProtectedRoute from "@/pages/sppg/ProtectedRoute";
import PublicDashboard from "@/pages/sppg/PublicDashboard";
import Reports from "@/pages/sppg/Reports";
import ServiceSchedules from "@/pages/sppg/ServiceSchedules";
import SppgProfile from "@/pages/sppg/SppgProfile";
import Trash from "@/pages/sppg/Trash";
import Users from "@/pages/sppg/Users";
import { Route, Routes } from "react-router";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PublicDashboard />} />
      <Route path="/login" element={<Login />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/admin" element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="data-penerima-manfaat" element={<DataPenerimaManfaat />} />
          <Route path="beneficiaries" element={<Beneficiaries />} />
          <Route path="trash" element={<Trash />} />
          <Route path="institutions" element={<Institutions />} />
          <Route path="categories" element={<Categories />} />
          <Route path="impor-ekspor" element={<ImporEkspor />} />
          <Route path="reports" element={<Reports />} />
          <Route path="laporan-mingguan" element={<LaporanMingguan />} />
          <Route path="audit-logs" element={<AuditLogs />} />
          <Route path="beneficiary-history" element={<BeneficiaryHistory />} />
          <Route path="service-schedules" element={<ServiceSchedules />} />
          <Route path="gis" element={<Gis />} />
          <Route path="sppg-profile" element={<SppgProfile />} />
          <Route path="users" element={<Users />} />
          <Route path="manual-book" element={<ManualBook />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
