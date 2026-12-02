import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTranslations } from "@/i18n";
import { OctagonAlertIcon } from "@/icons";

type ErrorModalProps = {
  open: boolean;
  message: string;
  title?: string;
  onClose: () => void;
  onRetry?: () => void;
};

/**
 * Modal error terpusat: dipakai semua halaman SPPG untuk menampilkan
 * kegagalan (muat data, simpan, hapus, impor, ekspor) sebagai dialog
 * yang jelas, bukan banner teks kecil. Tombol "Coba Lagi" hanya muncul
 * bila onRetry diberikan.
 */
export function ErrorModal({
  open,
  message,
  title,
  onClose,
  onRetry,
}: ErrorModalProps) {
  const t = useTranslations("errorModal");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <OctagonAlertIcon className="size-5" />
            </span>
            <DialogTitle>{title ?? t("title")}</DialogTitle>
          </div>
          <DialogDescription>{message || t("generic")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {onRetry ? (
            <Button type="button" variant="outline" onClick={onRetry}>
              {t("retry")}
            </Button>
          ) : null}
          <Button type="button" onClick={onClose}>
            {t("close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
