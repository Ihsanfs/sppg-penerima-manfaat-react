import {
  ArrowLeftRightIcon,
  BarChartIcon,
  CalendarIcon,
  ClockIcon,
  DocIcon,
  FileIcon,
  GearIcon,
  LayoutGridIcon,
  ListIcon,
  MapIcon,
  PieChartIcon,
  TableIcon,
  TaskIcon,
  TrashBinIcon,
  UserCircleIcon,
  UsersIcon,
} from "@/icons";
import type { NavItem } from "./types";

export const operasionalItems: NavItem[] = [
  {
    icon: <LayoutGridIcon className="size-6" />,
    key: "dashboard",
    path: "/admin",
  },
  {
    icon: <FileIcon className="size-6" />,
    key: "dataPenerimaManfaat",
    path: "/admin/data-penerima-manfaat",
  },
  {
    icon: <MapIcon className="size-6" />,
    key: "gis",
    path: "/admin/gis",
  },
  {
    icon: <CalendarIcon className="size-6" />,
    key: "serviceSchedules",
    path: "/admin/service-schedules",
  },
];

export const dataMasterItems: NavItem[] = [
  {
    icon: <TableIcon className="size-6" />,
    key: "institutions",
    path: "/admin/institutions",
  },
  {
    icon: <UserCircleIcon className="size-6" />,
    key: "beneficiaries",
    path: "/admin/beneficiaries",
  },
  {
    icon: <TrashBinIcon className="size-6" />,
    key: "trash",
    path: "/admin/trash",
  },
  {
    icon: <ArrowLeftRightIcon className="size-6" />,
    key: "imporEkspor",
    path: "/admin/impor-ekspor",
  },
  {
    icon: <ListIcon className="size-6" />,
    key: "categories",
    path: "/admin/categories",
  },
];

export const laporanItems: NavItem[] = [
  {
    icon: <FileIcon className="size-6" />,
    key: "reports",
    path: "/admin/reports",
  },
  {
    icon: <BarChartIcon className="size-6" />,
    key: "laporanMingguan",
    path: "/admin/laporan-mingguan",
  },
  {
    icon: <TaskIcon className="size-6" />,
    key: "auditLogs",
    path: "/admin/audit-logs",
  },
  {
    icon: <ClockIcon className="size-6" />,
    key: "beneficiaryHistory",
    path: "/admin/beneficiary-history",
  },
];

export const pengaturanItems: NavItem[] = [
  {
    icon: <GearIcon className="size-6" />,
    key: "sppgProfile",
    path: "/admin/sppg-profile",
  },
  {
    icon: <UsersIcon className="size-6" />,
    key: "users",
    path: "/admin/users",
  },
  {
    icon: <DocIcon className="size-6" />,
    key: "manualBook",
    path: "/admin/manual-book",
  },
  {
    icon: <PieChartIcon className="size-6" />,
    key: "publicDashboard",
    path: "/",
  },
];
