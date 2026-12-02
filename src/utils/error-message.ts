/**
 * Ambil pesan error yang aman ditampilkan ke pengguna: pesan dari Error
 * (biasanya pesan server yang sudah berbahasa Indonesia) atau fallback
 * bila nilainya bukan Error. Jangan pernah meneruskan stack trace.
 */
export function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}
