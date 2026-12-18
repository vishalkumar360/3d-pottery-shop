import { scene } from "@shared/brand.config";

/**
 * Returns why the home page should show the still shelves instead of the 3D studio, or null when the 3D studio
 * can run. Lost WebGL contexts, load errors and slow loads are handled by the scene host at runtime.
 */
export function stillReason(): string | null {
  if (typeof window === "undefined") return "server";
  const q = new URLSearchParams(window.location.search);
  if (q.has("still")) return "still";
  if (!scene.effect.enabled) return "off";
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return "reduced-motion";
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return "save-data";
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return "no-webgl2";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    return "no-webgl2";
  }
  return null;
}

/** Phone layout below this width. */
export const MOBILE_MAX = 760;
export const isMobileWidth = () => typeof window !== "undefined" && window.innerWidth <= MOBILE_MAX;
