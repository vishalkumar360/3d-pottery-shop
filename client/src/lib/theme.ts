import { scene, theme } from "@shared/brand.config";

/** Copies the brand colours and fonts from shared/brand.config.ts into CSS variables. */
export function applyTheme() {
  const root = document.documentElement.style;
  for (const [key, value] of Object.entries(theme.colors)) root.setProperty(`--jc-${key}`, value);
  root.setProperty("--jc-wall", scene.colors.wall);
  root.setProperty("--jc-font-display", `"${theme.fonts.display}", Georgia, serif`);
  root.setProperty("--jc-font-ui", `"${theme.fonts.ui}", ui-sans-serif, system-ui, sans-serif`);
}
