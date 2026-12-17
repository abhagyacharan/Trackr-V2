'use client';

import { SunMoon } from '@/components/icons';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useTheme, type Theme } from '@/lib/theme';
import { SettingsRow } from './settings-row';

/**
 * 4a Preferences, Theme: Light or Dark (no "System" choice; decisions 2026-12-18). Per device,
 * so it works offline and is never disabled. The whole app changes at once.
 */
export function ThemeRow() {
  const [theme, setTheme] = useTheme();
  return (
    <SettingsRow icon={<SunMoon aria-hidden="true" />} title="Theme" sub="This phone only">
      <ToggleGroup
        type="single"
        aria-label="Theme"
        value={theme}
        onValueChange={(v: string) => {
          // a tap on the chosen one sends '': keep the theme
          if (v === 'light' || v === 'dark') setTheme(v satisfies Theme);
        }}
      >
        <ToggleGroupItem value="light" className="min-w-[64px]">
          Light
        </ToggleGroupItem>
        <ToggleGroupItem value="dark" className="min-w-[64px]">
          Dark
        </ToggleGroupItem>
      </ToggleGroup>
    </SettingsRow>
  );
}
