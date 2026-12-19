import { toast } from "sonner";

/** The built script this page runs. */
const running = () => document.querySelector<HTMLScriptElement>('script[type="module"][src^="/assets/"]')?.getAttribute("src");

/**
 * Offers to reload when the server has a newer build than this page: an installed app stays in memory for days and has
 * no reload button. It asks instead of reloading, so a recipe being edited is not lost.
 */
export async function checkForUpdate(): Promise<void> {
  if (!import.meta.env.PROD) return;
  try {
    const response = await fetch("/api/version", { cache: "no-store" });
    if (!response.ok) return;
    const { script } = (await response.json()) as { script: string | null };
    if (!script || script === running()) return;
    toast("Nouvelle version de l’app", {
      id: "app-update", // asked again at each return: still one toast
      duration: Infinity,
      position: "top-center", // clear of the editor's save button
      style: { pointerEvents: "auto" }, // an open sheet turns the rest of the page off
      action: { label: "Recharger", onClick: () => location.reload() },
    });
  } catch {
    // offline: checked again at the next return
  }
}
