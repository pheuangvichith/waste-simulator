import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, MapPin, Search, Sliders, X } from 'lucide-react';
import { useSimulation } from '../../context/SimulationContext';
import { ALL_NAV_ITEMS } from './navConfig';
import { PRESET_LIST } from '../../simulation/presets';
import { VIENTIANE_PINS } from '../../geo/geoData';

interface CommandEntry {
  id: string;
  category: 'Pages' | 'Presets' | 'Vientiane Infrastructure';
  title: string;
  subtitle: string;
  action: () => void;
}

export function CommandModal() {
  const {
    commandModalOpen,
    setCommandModalOpen,
    navigate,
    applyPreset,
    setSelectedPinId,
    setScope,
  } = useSimulation();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandModalOpen) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandModalOpen]);

  const allEntries = useMemo<CommandEntry[]>(() => {
    const pages: CommandEntry[] = ALL_NAV_ITEMS.map((item) => ({
      id: `page-${item.route}`,
      category: 'Pages',
      title: item.label,
      subtitle: `${item.group} · ${item.description}`,
      action: () => navigate(item.route),
    }));

    const presets: CommandEntry[] = PRESET_LIST.map((p) => ({
      id: `preset-${p.id}`,
      category: 'Presets',
      title: `Apply Preset: ${p.name}`,
      subtitle: p.tagline,
      action: () => applyPreset(p.id),
    }));

    const pins: CommandEntry[] = VIENTIANE_PINS.map((pin) => ({
      id: `pin-${pin.id}`,
      category: 'Vientiane Infrastructure',
      title: pin.name,
      subtitle: `${pin.district} · Open in Spatial Explorer`,
      action: () => {
        setScope('vientiane');
        setSelectedPinId(pin.id);
        navigate('/spatial');
      },
    }));

    return [...pages, ...presets, ...pins];
  }, [applyPreset, navigate, setScope, setSelectedPinId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allEntries;
    return allEntries.filter(
      (entry) =>
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q)
    );
  }, [allEntries, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!commandModalOpen) return null;

  const executeEntry = (entry: CommandEntry) => {
    entry.action();
    setCommandModalOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setCommandModalOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      executeEntry(filtered[activeIndex]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick jump command modal"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/45 pt-20 px-4"
      onClick={() => setCommandModalOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <label htmlFor="quick-jump-input" className="sr-only">
            Jump to page, preset scenario, or Vientiane site
          </label>
          <input
            ref={inputRef}
            id="quick-jump-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, preset scenario, or Vientiane site..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandModalOpen(false)}
            aria-label="Close quick jump modal"
            className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-80 overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              No matching pages, presets, or infrastructure sites for "{query}".
            </div>
          ) : (
            <ul role="listbox" aria-label="Quick jump results">
              {filtered.map((entry, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => executeEntry(entry)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                        isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {entry.category === 'Presets' ? (
                          <Sliders className="h-4 w-4 text-[#0D7A5F] shrink-0 mt-0.5" />
                        ) : entry.category === 'Vientiane Infrastructure' ? (
                          <MapPin className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                        ) : (
                          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 truncate">
                            {entry.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{entry.subtitle}</div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {entry.category}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
          <span>Use ↑ ↓ arrows and Enter to select</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
