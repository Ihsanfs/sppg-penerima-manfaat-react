import { clearToken, getStoredUser } from "@/api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { ChevronDownIcon, LogOutIcon, UserCircleIcon } from "@/icons";
import { useTranslations } from "@/i18n";
import { cn } from "@/utils";
import { useState } from "react";
import { useNavigate } from "react-router";

export default function UserDropdown() {
  const t = useTranslations("header");
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const user = getStoredUser();
  // Identitas area admin menampilkan nama SPPG, bukan judul "Admin".
  const displayName = t("identityName");
  const displayEmail = user?.email || "admin@sppg.test";

  const handleLogout = () => {
    clearToken();
    navigate("/login", { replace: true });
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger className="dropdown-toggle flex items-center text-gray-700 dark:text-gray-400">
        <span className="me-3 flex size-11 items-center justify-center overflow-hidden rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
          <UserCircleIcon className="size-7" />
        </span>
        <span className="me-1 block max-w-32 truncate text-sm font-medium">
          {displayName}
        </span>
        <ChevronDownIcon
          className={cn(
            "size-5 text-gray-500 duration-200 dark:text-gray-400",
            isOpen ? "rotate-180" : "rotate-0",
          )}
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={12} className="w-65 p-3">
        <div className="px-3 py-2">
          <span className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {displayName}
          </span>
          <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
            {displayEmail}
          </span>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem variant="destructive" onClick={handleLogout}>
          <LogOutIcon />
          Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
