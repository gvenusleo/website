export const THEME_STORAGE_KEY = "theme";
export const THEME_CHANGE_EVENT = "site:themechange";

const THEME_COLORS = {
  light: "#FFFFFF",
  dark: "#0A0A0A",
} as const;

interface ApplyThemeOptions {
  persist?: boolean;
  transition?: boolean;
}

const colorSchemeQuery = () => window.matchMedia("(prefers-color-scheme: dark)");
const reducedMotionQuery = () => window.matchMedia("(prefers-reduced-motion: reduce)");

let systemListenerBound = false;

export function getSystemDark(): boolean {
  return colorSchemeQuery().matches;
}

export function isDarkTheme(): boolean {
  return document.documentElement.dataset.theme === "dark";
}

export function getSavedTheme(): "light" | "dark" | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

export function syncThemeColorMeta(dark: boolean): void {
  const color = dark ? THEME_COLORS.dark : THEME_COLORS.light;
  const meta = document.getElementById("theme-color-meta");
  if (meta) {
    meta.setAttribute("content", color);
  }
}

function commitTheme(dark: boolean, persist: boolean): void {
  if (dark) {
    document.documentElement.dataset.theme = "dark";
  } else {
    delete document.documentElement.dataset.theme;
  }

  syncThemeColorMeta(dark);

  if (persist) {
    try {
      // 切回与系统一致的配色时自动清除本地覆盖，恢复随系统主题自动切换
      if (dark === getSystemDark()) {
        localStorage.removeItem(THEME_STORAGE_KEY);
      } else {
        localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
      }
    } catch {
      // 隐私模式下忽略存储写入失败
    }
  }

  window.dispatchEvent(new CustomEvent<{ dark: boolean }>(THEME_CHANGE_EVENT, { detail: { dark } }));
}

export function applyTheme(dark: boolean, options: ApplyThemeOptions = {}): void {
  const { persist = true, transition = true } = options;
  const startViewTransition = document.startViewTransition?.bind(document);

  if (transition && startViewTransition && !reducedMotionQuery().matches) {
    startViewTransition(() => {
      commitTheme(dark, persist);
    });
    return;
  }

  commitTheme(dark, persist);
}

export function toggleTheme(): void {
  applyTheme(!isDarkTheme(), { persist: true, transition: true });
}

function ensureSystemThemeSync(): void {
  if (systemListenerBound) return;
  systemListenerBound = true;
  colorSchemeQuery().addEventListener("change", (ev) => {
    if (getSavedTheme() !== null) return;
    commitTheme(ev.matches, false);
  });
}

export function watchTheme(onChange: (dark: boolean) => void): () => void {
  ensureSystemThemeSync();
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<{ dark?: boolean }>).detail;
    onChange(typeof detail?.dark === "boolean" ? detail.dark : isDarkTheme());
  };
  window.addEventListener(THEME_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, handler);
  };
}
