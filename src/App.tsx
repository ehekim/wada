import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { FavoriteItem, Lang, ViewMode, WadaDecision } from './types';
import {
  COLORS,
  COMBINATIONS,
  decisionKey,
  formatRgb,
  getColorsForDecision,
} from './lib/wada';
import { decideColor } from './lib/decide';
import { loadFavorites, toggleFavoriteItem } from './lib/favorites';
import { COPY, loadLang, saveLang } from './lib/i18n';
import {
  computeProportions,
  deriveContextRoles,
  formatCssVariables,
  formatHexList,
} from './lib/palette';
import { exportPaletteCardPng } from './lib/exportCard';

const TYPEWRITER_MS = 30;

async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Fallback below
  }
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  try {
    document.execCommand('copy');
  } finally {
    document.body.removeChild(el);
  }
}

function formatArchiveDate(timestamp: number | undefined, lang: Lang): string {
  if (!timestamp || !Number.isFinite(timestamp)) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      day: '2-digit',
      month: lang === 'tr' ? '2-digit' : 'short',
      year: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const [view, setView] = useState<ViewMode>('home');
  const [menuOpen, setMenuOpen] = useState(false);

  // Opening typewriter + input state
  const [query, setQuery] = useState('');
  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [typedLength, setTypedLength] = useState(0);
  const [typewriterCycle, setTypewriterCycle] = useState(0);

  // Result state
  const [decision, setDecision] = useState<WadaDecision | null>(null);
  const [seenIds, setSeenIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Favorites & Browse state
  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => loadFavorites());
  const [browseTab, setBrowseTab] = useState<'colors' | 'combos'>('combos');

  const homeInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const t = COPY[lang];
  const promptText = t.prompt;

  useEffect(() => {
    document.documentElement.lang = lang;
    saveLang(lang);
  }, [lang]);

  // Typewriter animation on home screen when not editing
  useEffect(() => {
    if (view !== 'home' || isEditingPrompt) return;

    setTypedLength(0);
    let idx = 0;
    const interval = window.setInterval(() => {
      idx += 1;
      setTypedLength(idx);
      if (idx >= promptText.length) {
        window.clearInterval(interval);
      }
    }, TYPEWRITER_MS);

    return () => window.clearInterval(interval);
  }, [view, isEditingPrompt, promptText, typewriterCycle]);

  // Focus input immediately when switching from typewriter to active editing
  useEffect(() => {
    if (view === 'home' && isEditingPrompt) {
      homeInputRef.current?.focus();
    }
  }, [view, isEditingPrompt]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const activeColors = useMemo(
    () => (decision ? getColorsForDecision(decision) : []),
    [decision]
  );

  const proportions = useMemo(() => computeProportions(activeColors), [activeColors]);
  const contextRoles = useMemo(() => deriveContextRoles(activeColors), [activeColors]);

  const isCurrentFavorite = useMemo(() => {
    if (!decision) return false;
    const key = decisionKey(decision);
    return favorites.some((f) => f.key === key);
  }, [decision, favorites]);

  function returnHome(focusInput = false) {
    setMenuOpen(false);
    setDecision(null);
    setSeenIds([]);
    setQuery('');
    setIsEditingPrompt(focusInput);
    setView('home');
    if (!focusInput) {
      setTypewriterCycle((c) => c + 1);
    }
  }

  function handleActivatePrompt() {
    if (!isEditingPrompt) {
      setIsEditingPrompt(true);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();

    if (!trimmed) {
      returnHome();
      return;
    }

    setLoading(true);
    try {
      const next = await decideColor(trimmed, lang);
      setDecision(next);
      setSeenIds([next.id]);
      setView('result');
    } finally {
      setLoading(false);
    }
  }

  async function handleAnother() {
    const trimmed = query.trim();
    if (!trimmed || loading) return;

    const excludeList =
      decision && !seenIds.includes(decision.id) ? [...seenIds, decision.id] : seenIds;

    setLoading(true);
    try {
      const next = await decideColor(trimmed, lang, excludeList);
      setDecision(next);
      setSeenIds((prev) => (prev.includes(next.id) ? prev : [...prev, next.id]));
    } finally {
      setLoading(false);
    }
  }

  async function handleExportPng() {
    if (!decision || activeColors.length === 0) return;
    await exportPaletteCardPng(decision, activeColors, query);
    setCopiedId('export-png');
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null);
    }, 1200);
  }

  async function handleCopy(tokenId: string, value: string) {
    await copyText(value);
    setCopiedId(tokenId);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null);
    }, 1200);
  }

  function handleToggleFavorite() {
    if (!decision) return;
    setFavorites((prev) => toggleFavoriteItem(prev, decision, query));
  }

  function handleRemoveFavorite(item: FavoriteItem) {
    setFavorites((prev) =>
      toggleFavoriteItem(prev, { mode: item.mode, id: item.id })
    );
  }

  function openDecision(next: WadaDecision, savedQuery?: string) {
    setMenuOpen(false);
    setDecision(next);
    setSeenIds([next.id]);
    setQuery(savedQuery ?? '');
    setView('result');
  }

  const typingDone = typedLength >= promptText.length;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <button
          type="button"
          className="menu-btn"
          aria-label="Menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? (
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <line x1="4" y1="4" x2="16" y2="16" stroke="currentColor" strokeWidth="1.4" />
              <line x1="16" y1="4" x2="4" y2="16" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <line x1="2" y1="7" x2="18" y2="7" stroke="currentColor" strokeWidth="1.4" />
              <line x1="2" y1="13" x2="14" y2="13" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          )}
        </button>

        <div className="lang-toggle" role="group" aria-label="Language">
          <button
            type="button"
            className={`lang-btn ${lang === 'tr' ? 'active' : ''}`}
            onClick={() => setLang('tr')}
          >
            TR
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
            onClick={() => setLang('en')}
          >
            EN
          </button>
        </div>
      </header>

      {menuOpen && (
        <nav
          className="menu-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
        >
          <div className="menu-list">
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                setMenuOpen(false);
                setView('favorites');
              }}
            >
              {t.favorites}
            </button>
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                setMenuOpen(false);
                setView('browse');
              }}
            >
              {t.browse}
            </button>
          </div>
        </nav>
      )}

      {view === 'home' && (
        <main className="void-center">
          <form className="void-form" onSubmit={handleSubmit}>
            {!isEditingPrompt ? (
              <div
                className="void-prompt-trigger"
                role="button"
                tabIndex={0}
                onClick={handleActivatePrompt}
                onKeyDown={(e) => {
                  if (e.key.length === 1 || e.key === 'Enter' || e.key === ' ') {
                    handleActivatePrompt();
                  }
                }}
              >
                <span className="void-prompt-text">
                  {promptText.slice(0, typedLength)}
                  {typingDone && (
                    <span className="blink-caret" aria-hidden="true">
                      |
                    </span>
                  )}
                </span>
              </div>
            ) : (
              <input
                ref={homeInputRef}
                type="text"
                className={`void-input ${loading ? 'is-loading' : ''}`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => {
                  if (!query.trim() && !loading) {
                    setIsEditingPrompt(false);
                    setTypedLength(promptText.length);
                  }
                }}
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label={promptText}
              />
            )}
          </form>
        </main>
      )}

      {view === 'result' && decision && (
        <main className="result-stage">
          <form className="result-query-form" onSubmit={handleSubmit}>
            <input
              type="text"
              className={`result-query-input ${loading ? 'is-loading' : ''}`}
              value={query}
              placeholder={promptText}
              onChange={(e) => setQuery(e.target.value)}
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label={promptText}
            />
          </form>

          <section
            className={`swatch-stack ${decision.mode === 'mono' ? 'mono' : ''} count-${activeColors.length}`}
          >
            {activeColors.map((color) => {
              const hexToken = `hex-${color.id}`;
              const rgbToken = `rgb-${color.id}`;
              const rgbStr = formatRgb(color.rgb);
              return (
                <div key={color.id} className="swatch-item">
                  <button
                    type="button"
                    className="swatch-block"
                    style={{ backgroundColor: color.hex }}
                    aria-label={`${color.name} ${color.hex}`}
                    onClick={() => handleCopy(hexToken, color.hex)}
                  />
                  <div className="swatch-meta">
                    <span className="swatch-name">{color.name}</span>
                    <div className="swatch-codes">
                      <button
                        type="button"
                        className={`code-btn ${copiedId === hexToken ? 'copied' : ''}`}
                        onClick={() => handleCopy(hexToken, color.hex)}
                      >
                        {copiedId === hexToken ? t.copied : color.hex}
                      </button>
                      <button
                        type="button"
                        className={`code-btn ${copiedId === rgbToken ? 'copied' : ''}`}
                        onClick={() => handleCopy(rgbToken, rgbStr)}
                      >
                        {copiedId === rgbToken ? t.copied : rgbStr}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          {decision.reason && (
            <p className="result-reason">{decision.reason}</p>
          )}

          {proportions.length > 0 && (
            <section className="context-preview" aria-label="Context preview">
              <div className="proportion-wrap">
                <div className="proportion-bar">
                  {proportions.map((seg, i) => (
                    <span
                      key={`${seg.hex}-${i}`}
                      className="proportion-segment"
                      style={{ width: `${seg.pct}%`, backgroundColor: seg.hex }}
                    />
                  ))}
                </div>
                <div className="proportion-labels">
                  {proportions.map((seg, i) => (
                    <span
                      key={`lbl-${seg.hex}-${i}`}
                      className="proportion-label"
                      style={{ width: `${seg.pct}%` }}
                    >
                      {seg.label}
                    </span>
                  ))}
                </div>
              </div>

              <div
                className="mini-context-card"
                style={{
                  backgroundColor: contextRoles.bg,
                  color: contextRoles.fg,
                }}
              >
                <span
                  className="mini-context-accent"
                  style={{ backgroundColor: contextRoles.accent }}
                />
                <span className="mini-context-title">
                  {query.trim() ||
                    (decision.mode === 'combo'
                      ? `No. ${String(decision.id).padStart(3, '0')}`
                      : activeColors[0]?.name || 'Wada')}
                </span>
                <span className="mini-context-sub">
                  {decision.mode === 'combo'
                    ? `No. ${String(decision.id).padStart(3, '0')}`
                    : `#${decision.id}`}
                </span>
              </div>
            </section>
          )}

          <div className="export-row">
            <button
              type="button"
              className={`export-btn ${copiedId === 'export-hex' ? 'confirmed' : ''}`}
              onClick={() => handleCopy('export-hex', formatHexList(activeColors))}
            >
              {copiedId === 'export-hex' ? t.copied : t.copyHex}
            </button>
            <button
              type="button"
              className={`export-btn ${copiedId === 'export-css' ? 'confirmed' : ''}`}
              onClick={() => handleCopy('export-css', formatCssVariables(activeColors))}
            >
              {copiedId === 'export-css' ? t.copied : t.copyCss}
            </button>
            <button
              type="button"
              className={`export-btn ${copiedId === 'export-png' ? 'confirmed' : ''}`}
              onClick={handleExportPng}
            >
              {copiedId === 'export-png' ? t.exported : t.downloadPng}
            </button>
          </div>

          <footer className="result-footer">
            <span className="ref-label">
              {decision.mode === 'combo'
                ? `No. ${String(decision.id).padStart(3, '0')}`
                : `#${decision.id}`}
            </span>

            <div className="result-actions">
              {query.trim().length > 0 && (
                <button
                  type="button"
                  className="write-again-btn"
                  disabled={loading}
                  onClick={handleAnother}
                >
                  {t.another}
                </button>
              )}

              <button
                type="button"
                className="write-again-btn"
                onClick={() => returnHome(true)}
              >
                {t.writeAgain}
              </button>

              <button
                type="button"
                className={`fav-btn ${isCurrentFavorite ? 'active' : ''}`}
                onClick={handleToggleFavorite}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path
                    d="M3.5 2.5H12.5V14L8 10.8L3.5 14V2.5Z"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    fill={isCurrentFavorite ? 'currentColor' : 'none'}
                  />
                </svg>
                <span>{isCurrentFavorite ? t.saved : t.save}</span>
              </button>
            </div>
          </footer>
        </main>
      )}

      {view === 'favorites' && (
        <main className="list-stage">
          <div className="sub-nav">
            <button type="button" className="sub-tab" onClick={() => returnHome(false)}>
              ← {t.back}
            </button>
            <span className="sub-tab active">{t.favorites}</span>
          </div>

          {favorites.length === 0 ? (
            <p className="empty-note">{t.emptyFavorites}</p>
          ) : (
            <div className="fav-list">
              {favorites.map((item) => {
                const itemColors = getColorsForDecision({
                  mode: item.mode,
                  id: item.id,
                });
                return (
                  <div key={item.key} className="fav-row">
                    <button
                      type="button"
                      className="fav-open-btn"
                      onClick={() =>
                        openDecision(
                          {
                            mode: item.mode,
                            id: item.id,
                            reason: item.reason,
                          },
                          item.query
                        )
                      }
                    >
                      <div className="strip">
                        {itemColors.map((c) => (
                          <span
                            key={c.id}
                            className="strip-cell"
                            style={{ backgroundColor: c.hex }}
                          />
                        ))}
                      </div>
                      <div className="fav-caption">
                        {item.query ? (
                          <span className="fav-note-line">
                            <span className="fav-query-text">{item.query}</span>
                            {item.savedAt ? (
                              <span className="fav-date-text">
                                {formatArchiveDate(item.savedAt, lang)}
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="fav-note-line">
                            <span className="fav-date-text">
                              {item.mode === 'mono' ? itemColors[0]?.name : ''}
                            </span>
                          </span>
                        )}
                        <span className="ref-label">
                          {item.mode === 'combo'
                            ? `No. ${String(item.id).padStart(3, '0')}`
                            : `#${item.id}`}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="fav-remove-btn"
                      aria-label="Remove"
                      onClick={() => handleRemoveFavorite(item)}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      )}

      {view === 'browse' && (
        <main className="list-stage">
          <div className="sub-nav">
            <button type="button" className="sub-tab" onClick={() => returnHome(false)}>
              ← {t.back}
            </button>
            <button
              type="button"
              className={`sub-tab ${browseTab === 'combos' ? 'active' : ''}`}
              onClick={() => setBrowseTab('combos')}
            >
              {t.combosTab} ({COMBINATIONS.length})
            </button>
            <button
              type="button"
              className={`sub-tab ${browseTab === 'colors' ? 'active' : ''}`}
              onClick={() => setBrowseTab('colors')}
            >
              {t.colorsTab} ({COLORS.length})
            </button>
          </div>

          {browseTab === 'colors' ? (
            <div className="color-grid">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="color-tile"
                  onClick={() => openDecision({ mode: 'mono', id: c.id })}
                >
                  <span
                    className="color-tile-block"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span className="color-tile-label">{c.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="combo-grid">
              {COMBINATIONS.map((combo) => {
                const comboColors = getColorsForDecision({
                  mode: 'combo',
                  id: combo.id,
                });
                return (
                  <button
                    key={combo.id}
                    type="button"
                    className="combo-tile"
                    onClick={() => openDecision({ mode: 'combo', id: combo.id })}
                  >
                    <span className="combo-tile-strip">
                      {comboColors.map((c) => (
                        <span
                          key={c.id}
                          className="strip-cell"
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </span>
                    <span className="combo-tile-label">N° {combo.id}</span>
                  </button>
                );
              })}
            </div>
          )}
        </main>
      )}
    </div>
  );
}
