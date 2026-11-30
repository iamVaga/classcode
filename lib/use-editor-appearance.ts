'use client';

import {useEffect, useState, useSyncExternalStore} from 'react';
import {useTheme} from '@/components/theme-provider';

export type EditorTheme = 'light' | 'dark' | 'high';

function useMedia(query: string) {
  return useSyncExternalStore(
    notify => {
      const media = window.matchMedia(query);
      media.addEventListener('change', notify);
      return () => media.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

function getThemeChoice() {
  try {
    const value = localStorage.getItem('classcode-theme');
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

export function useEditorAppearance() {
  const {theme, chooseTheme} = useTheme();
  const dark = useMedia('(prefers-color-scheme: dark)');
  const enhanced = useMedia('(prefers-contrast: more)');
  const forced = useMedia('(forced-colors: active)');
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const [explicit, setExplicit] = useState(false);
  const [contrast, setContrast] = useState<boolean>();
  const [accessibleSyntax, setAccessibleSyntax] = useState(false);
  const [lineSpacing, setLineSpacing] = useState(1.6);
  const [readable, setReadable] = useState(false);

  useEffect(() => {
    function read() {
      setExplicit(getThemeChoice() !== null);
      try {
        const value = JSON.parse(localStorage.getItem('classcode-accessibility') || 'null');
        setContrast(typeof value?.contrast === 'boolean' ? value.contrast : undefined);
        setReadable(value?.readable === true);
      } catch {
        setContrast(undefined);
        setReadable(false);
      }
    }
    read();
    function preferences(event: Event) {
      const value = (event as CustomEvent<{contrast?: boolean; readable?: boolean}>).detail;
      setReadable(value?.readable === true);
      // The menu reports existing preferences on mount without creating a manual choice.
      if (typeof value?.contrast === 'boolean') read();
    }
    window.addEventListener('storage', read);
    window.addEventListener('classcode-preferences-change', preferences);
    return () => {
      window.removeEventListener('storage', read);
      window.removeEventListener('classcode-preferences-change', preferences);
    };
  }, []);

  const base = explicit ? theme : dark ? 'dark' : 'light';
  const high = forced || (contrast ?? enhanced);
  const editorTheme: EditorTheme = high ? 'high' : base;
  function chooseContrast(next: boolean) {
    setContrast(next);
    try {
      const stored = JSON.parse(localStorage.getItem('classcode-accessibility') || 'null');
      localStorage.setItem('classcode-accessibility', JSON.stringify({...stored, contrast: next}));
    } catch {}
  }
  return {
    base, theme: editorTheme, high, forced, reduced, readable, accessibleSyntax, setAccessibleSyntax,
    lineSpacing, setLineSpacing,
    chooseContrast,
    toggleTheme: () => {
      if (forced) return;
      if (high) {
        chooseContrast(false);
        return;
      }
      chooseTheme(base === 'dark' ? 'light' : 'dark');
      setExplicit(true);
    },
  };
}
