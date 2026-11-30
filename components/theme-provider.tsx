'use client';

import {createContext, useContext, useLayoutEffect, useState, type ReactNode} from 'react';

type Theme = 'light' | 'dark';
const storageKey = 'classcode-theme';
const ThemeContext = createContext<{theme: Theme; toggleTheme: () => void; chooseTheme: (next: Theme) => void}>({
  theme: 'dark',
  toggleTheme: () => {},
  chooseTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export default function ThemeProvider({children}: {children: ReactNode}) {
  const [theme, setTheme] = useState<Theme>('dark');

  function applyTheme(next: Theme) {
    document.documentElement.dataset.theme = next;
    setTheme(next);
  }

  useLayoutEffect(() => {
    try {
      applyTheme(localStorage.getItem(storageKey) === 'light' ? 'light' : 'dark');
    } catch {
      applyTheme('dark');
    }
    function syncTheme(event: StorageEvent) {
      if (event.key === storageKey) applyTheme(event.newValue === 'light' ? 'light' : 'dark');
    }
    window.addEventListener('storage', syncTheme);
    return () => window.removeEventListener('storage', syncTheme);
  }, []);

  function chooseTheme(next: Theme) {
    applyTheme(next);
    try { localStorage.setItem(storageKey, next); } catch {}
  }

  function toggleTheme() {
    chooseTheme(theme === 'dark' ? 'light' : 'dark');
  }

  return <ThemeContext.Provider value={{theme, toggleTheme, chooseTheme}}>{children}</ThemeContext.Provider>;
}
