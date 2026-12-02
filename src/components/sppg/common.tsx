import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/utils";
import { type ReactNode } from "react";

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-title-lg font-semibold text-gray-800 dark:text-white/90">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  accent = "brand",
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: "brand" | "green" | "blue" | "amber";
  icon?: ReactNode;
}) {
  const accents = {
    brand: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400",
    green: "bg-green-50 text-green-600 dark:bg-green-500/15 dark:text-green-400",
    blue: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400",
    amber:
      "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
  };
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-theme-xs dark:border-gray-800 dark:bg-white/3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
          <p className="mt-2 text-3xl font-semibold text-gray-800 dark:text-white/90">
            {value}
          </p>
          {hint && (
            <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
              {hint}
            </p>
          )}
        </div>
        <span
          className={cn(
            "flex size-10 items-center justify-center rounded-xl",
            accents[accent],
          )}
        >
          {icon}
        </span>
      </div>
    </div>
  );
}

export function AlertBanner({
  message,
  variant = "error",
}: {
  message: string | null;
  variant?: "error" | "success" | "info" | "warning";
}) {
  if (!message) return null;
  const styles = {
    error:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300",
    success:
      "border-green-200 bg-green-50 text-green-700 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-300",
    info: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300",
    warning:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
  };
  return (
    <div
      role="alert"
      className={cn("mb-5 rounded-xl border px-4 py-3 text-sm", styles[variant])}
    >
      {message}
    </div>
  );
}

export function FormField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </span>
      {children}
    </label>
  );
}

export function LoadingState({ label = "Memuat data..." }: { label?: string }) {
  return (
    <div className="flex min-h-60 items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white text-sm text-gray-500 dark:border-gray-800 dark:bg-white/3 dark:text-gray-400">
      <Spinner className="size-5" />
      <span>{label}</span>
    </div>
  );
}
