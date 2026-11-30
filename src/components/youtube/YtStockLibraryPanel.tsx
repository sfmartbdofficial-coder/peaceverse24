import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Search,
  Sparkles,
  Check,
  Loader2,
  AlertCircle,
  Image as ImageIcon,
} from 'lucide-react';

export interface StockLibraryImage {
  id: number;
  tags: string;
  previewURL: string;
  webformatURL: string;
  largeImageURL: string;
  user: string;
  imageWidth: number;
  imageHeight: number;
}

interface YtStockLibraryPanelProps {
  isOpen: boolean;
  selectedImageUrl?: string;
  onClose: () => void;
  onSelectImage: (image: {
    id: number;
    url: string;
    previewUrl: string;
    tags: string;
    author: string;
  }) => void;
}

const QUICK_SEARCH_TERMS = [
  'islamic background',
  'mosque',
  'quran',
  'nature',
  'ramadan',
  'kaaba',
];

export const YtStockLibraryPanel: React.FC<YtStockLibraryPanelProps> = ({
  isOpen,
  selectedImageUrl,
  onClose,
  onSelectImage,
}) => {
  const [query, setQuery] = useState('islamic background');
  const [activeQuery, setActiveQuery] = useState('islamic background');
  const [results, setResults] = useState<StockLibraryImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const searchPixabay = useCallback(async (searchTerm: string) => {
    const clean = searchTerm.trim() || 'islamic background';
    setActiveQuery(clean);
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/pixabay/search?q=${encodeURIComponent(clean)}`,
        { headers: { Accept: 'application/json' } }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        if (data?.code === 'PIXABAY_NOT_CONFIGURED') {
          setErrorMsg(
            'PIXABAY_API_KEY env variable সেট করা নেই। Cloudflare / Server Environment Variables-এ PIXABAY_API_KEY যোগ করুন।'
          );
        } else {
          setErrorMsg(data?.error || 'Could not load Stock Library images.');
        }
        setResults([]);
        return;
      }
      setResults(Array.isArray(data.hits) ? data.hits : []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error while fetching Stock Library.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void searchPixabay(activeQuery || 'islamic background');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void searchPixabay(query);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-end sm:items-stretch sm:justify-end"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg md:max-w-xl h-[90vh] sm:h-full bg-[#07110d] text-zinc-100 border-t sm:border-t-0 sm:border-l border-emerald-500/25 rounded-t-3xl sm:rounded-none shadow-2xl flex flex-col overflow-hidden"
        aria-label="Stock Library"
      >
        {/* Header - Dark Islamic Theme */}
        <div className="px-4 sm:px-5 py-4 bg-gradient-to-r from-[#0b1f17] via-[#091812] to-[#0b1f17] border-b border-emerald-500/20 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                Stock Library
              </h3>
              <p className="text-[11px] text-emerald-300/80 truncate">
                Halal &amp; Peaceful Thumbnails · Powered by Pixabay
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Stock Library"
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Quick Chips */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#0a1611] border-b border-emerald-500/15 space-y-2.5 shrink-0">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <div className="flex-1 flex items-center h-10 px-3 rounded-xl bg-[#0f221a] border border-emerald-500/25 focus-within:border-emerald-400 transition-colors">
              <Search className="w-4 h-4 text-emerald-400 shrink-0 mr-2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search islamic background, mosque, quran, nature..."
                className="w-full bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-10 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-extrabold shrink-0 cursor-pointer transition-colors"
            >
              Search
            </button>
          </form>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {QUICK_SEARCH_TERMS.map((term) => {
              const active = activeQuery.toLowerCase() === term.toLowerCase();
              return (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    void searchPixabay(term);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#16A34A] text-white border border-emerald-400/50'
                      : 'bg-[#0f221a] hover:bg-[#152e23] text-emerald-200/90 border border-emerald-500/20'
                  }`}
                >
                  {term}
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2.5 text-emerald-300">
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-xs font-semibold">Loading Stock Library...</p>
            </div>
          ) : errorMsg ? (
            <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-extrabold text-amber-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Stock Library Notice</span>
              </div>
              <p className="leading-relaxed text-amber-100/90">{errorMsg}</p>
            </div>
          ) : results.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center gap-2 text-zinc-400 text-center">
              <ImageIcon className="w-8 h-8 text-emerald-500/40" />
              <p className="text-sm font-bold text-zinc-200">No images found</p>
              <p className="text-xs text-zinc-400">
                Try searching &quot;mosque&quot;, &quot;quran&quot;, or &quot;nature&quot;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {results.map((hit) => {
                const targetUrl = hit.largeImageURL || hit.webformatURL;
                const isSelected =
                  Boolean(selectedImageUrl) &&
                  (selectedImageUrl === targetUrl ||
                    selectedImageUrl === hit.webformatURL);

                return (
                  <div
                    key={hit.id}
                    className={`group rounded-2xl overflow-hidden bg-[#0d1c15] border transition-all flex flex-col ${
                      isSelected
                        ? 'border-emerald-400 ring-2 ring-emerald-400/30'
                        : 'border-emerald-500/20 hover:border-emerald-400/60'
                    }`}
                  >
                    <div className="relative aspect-video bg-black/50 overflow-hidden">
                      <img
                        src={hit.webformatURL || hit.previewURL}
                        alt={hit.tags || 'Stock image'}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {isSelected && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#16A34A] text-white text-[10px] font-extrabold inline-flex items-center gap-1 shadow">
                          <Check className="w-3 h-3" />
                          Selected
                        </span>
                      )}
                    </div>

                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-zinc-100 truncate capitalize">
                          {hit.tags ? hit.tags.split(',')[0].trim() : 'Halal Visual'}
                        </p>
                        <p className="text-[10px] text-emerald-300/70 truncate">
                          by {hit.user}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectImage({
                            id: hit.id,
                            url: targetUrl,
                            previewUrl: hit.webformatURL || hit.previewURL,
                            tags: hit.tags,
                            author: hit.user,
                          });
                          onClose();
                        }}
                        className="h-8 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] active:scale-95 text-white text-xs font-extrabold shrink-0 cursor-pointer transition-all"
                      >
                        Use
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
