import {
  FileIcon,
  LayoutGridIcon,
  ListIcon,
  MapIcon,
  PieChartIcon,
  TableIcon,
  UserCircleIcon,
} from "@/icons";
import type { NavItem } from "./types";

export const navItems: NavItem[] = [
  {
    icon: <LayoutGridIcon className="size-6" />,
    key: "dashboard",
    path: "/admin",
  },
  {
    icon: <UserCircleIcon className="size-6" />,
    key: "beneficiaries",
    path: "/admin/beneficiaries",
  },
  {
    icon: <TableIcon className="size-6" />,
    key: "institutions",
    path: "/admin/institutions",
  },
  {
    icon: <ListIcon className="size-6" />,
    key: "categories",
    path: "/admin/categories",
  },
  {
    icon: <FileIcon className="size-6" />,
    key: "reports",
    path: "/admin/reports",
  },
  {
    icon: <MapIcon className="size-6" />,
    key: "gis",
    path: "/admin/gis",
  },
  {
    icon: <PieChartIcon className="size-6" />,
    key: "publicDashboard",
    path: "/",
  },
];

export const othersItems: NavItem[] = [];
export const supportItems: NavItem[] = [];
