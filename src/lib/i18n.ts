import type { Lang } from '../types';

export const COPY: Record<
  Lang,
  {
    prompt: string;
    favorites: string;
    browse: string;
    copied: string;
    colorsTab: string;
    combosTab: string;
    emptyFavorites: string;
    save: string;
    saved: string;
    back: string;
    writeAgain: string;
    another: string;
    copyHex: string;
    copyCss: string;
    downloadPng: string;
    exported: string;
  }
> = {
  tr: {
    prompt: 'ne tasarlıyorsunuz?',
    favorites: 'Favoriler',
    browse: 'Renklere ve kombinasyonlara göz at',
    copied: 'Kopyalandı',
    colorsTab: 'Renkler',
    combosTab: 'Kombinasyonlar',
    emptyFavorites: 'henüz favori yok',
    save: 'kaydet',
    saved: 'kaydedildi',
    back: 'geri',
    writeAgain: 'Tekrar yaz',
    another: 'Başka öner',
    copyHex: 'HEX kopyala',
    copyCss: 'CSS kopyala',
    downloadPng: 'Kart indir',
    exported: 'İndirildi',
  },
  en: {
    prompt: 'what are you designing?',
    favorites: 'Favorites',
    browse: 'Browse colors and combinations',
    copied: 'Copied',
    colorsTab: 'Colors',
    combosTab: 'Combinations',
    emptyFavorites: 'no favorites yet',
    save: 'save',
    saved: 'saved',
    back: 'back',
    writeAgain: 'Write again',
    another: 'Another',
    copyHex: 'Copy HEX',
    copyCss: 'Copy CSS',
    downloadPng: 'Download PNG',
    exported: 'Saved',
  },
};

const LANG_KEY = 'wada.lang.v1';

export function loadLang(): Lang {
  try {
    const stored = window.localStorage.getItem(LANG_KEY);
    if (stored === 'tr' || stored === 'en') return stored;
  } catch {
    // ignore
  }
  return 'tr';
}

export function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}
