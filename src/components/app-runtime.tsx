"use client";

import { useEffect } from "react";
import { applyTheme, readThemePreference } from "@/modules/theme/theme";

/**
 * Browser-only housekeeping for every page: registers the service worker (in
 * production builds) and follows the phone's light/dark switch when the
 * resident's preference is "system".
 */
export function AppRuntime() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // no service worker: the app still works, just not offline
      });
    }
    const media = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readThemePreference() === "system") applyTheme("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return null;
}
