"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  readThemePreference,
  saveThemePreference,
  type ThemePreference,
} from "@/modules/theme/theme";

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "Phone setting", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

export function ThemeControl() {
  const [preference, setPreference] = useState<ThemePreference | null>(null);
  useEffect(() => setPreference(readThemePreference()), []);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm text-muted-foreground">Appearance</legend>
      <div className="grid grid-cols-3 gap-2">
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <label
            key={value}
            className={cn(
              "flex h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border text-sm",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
              preference === value && "border-primary text-primary",
            )}
          >
            <input
              type="radio"
              name="theme"
              value={value}
              className="sr-only"
              checked={preference === value}
              onChange={() => {
                setPreference(value);
                saveThemePreference(value);
              }}
            />
            <Icon aria-hidden className="size-5" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
