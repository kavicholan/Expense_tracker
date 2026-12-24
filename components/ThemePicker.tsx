'use client';

import { Check, Palette } from 'lucide-react';
import { useEffect, useState } from 'react';

// The colours are in app/globals.css, under the same names. The first one is the default.
const THEMES = [
  { id: 'avengers', name: 'Avengers' },
  { id: 'iron', name: 'Iron Gold' },
  { id: 'shield', name: 'Shield Blue' },
  { id: 'gamma', name: 'Gamma Green' },
  { id: 'vibranium', name: 'Vibranium' },
  { id: 'spider', name: 'Web Slinger' },
  { id: 'thunder', name: 'Thunder' },
  { id: 'mystic', name: 'Mystic Arts' },
  { id: 'knight', name: 'Dark Knight' },
  { id: 'cosmic', name: 'Cosmic' },
  { id: 'widow', name: 'Black Widow' },
  { id: 'sunset', name: 'Sunset' },
];
const MODES = [{ id: 'auto', name: 'Auto' }, { id: 'light', name: 'Light' }, { id: 'dark', name: 'Dark' }];

function useSaved(key: 'theme' | 'mode', options: { id: string }[]) {
  const [value, setValue] = useState(options[0].id);
  useEffect(() => {
    const saved = document.documentElement.dataset[key];
    if (options.some((o) => o.id === saved)) setValue(saved!);
  }, [key, options]);
  const save = (next: string) => {
    setValue(next);
    document.documentElement.dataset[key] = next;
    localStorage.setItem(key, next);
  };
  return [value, save] as const;
}

export function ThemePicker() {
  const [theme, setTheme] = useSaved('theme', THEMES);
  const [mode, setMode] = useSaved('mode', MODES);

  return (
    <>
      <button className="icon-button" popoverTarget="themes" title="Change theme" aria-label="Change theme"><Palette size={20} /></button>
      <div id="themes" popover="auto" className="themes">
        <fieldset className="theme-grid">
          <legend>Theme</legend>
          {THEMES.map(({ id, name }) => (
            <label key={id}>
              <input className="sr-only" type="radio" name="theme" checked={theme === id} onChange={() => setTheme(id)} />
              <span className="swatch" data-theme={id}><i className="emblem" />{theme === id && <Check size={20} strokeWidth={3} aria-hidden="true" />}</span>
              {name}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Brightness</legend>
          <div className="segments">
            {MODES.map(({ id, name }) => (
              <label key={id}><input className="sr-only" type="radio" name="mode" checked={mode === id} onChange={() => setMode(id)} />{name}</label>
            ))}
          </div>
        </fieldset>
      </div>
    </>
  );
}
