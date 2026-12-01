import { SidebarHeader } from "@/components/ui/sidebar";
import { cn } from "@/utils";
import { Link } from "react-router";

interface AppSidebarHeaderProps {
  showContent: boolean;
}

export default function AppSidebarHeader({
  showContent,
}: AppSidebarHeaderProps) {
  return (
    <SidebarHeader className="px-5 pt-5 pb-8">
      <Link
        to="/admin"
        className={cn(
          "flex items-center gap-3",
          !showContent ? "justify-center" : "justify-start",
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-lg font-bold text-white">
          S
        </span>
        {showContent && (
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-gray-800 dark:text-white/90">
              SPPG Samarang
            </span>
            <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
              Penerima Manfaat
            </span>
          </span>
        )}
      </Link>
    </SidebarHeader>
  );
}
