import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Search,
  Sparkles,
  Check,
  Loader2,
  Image as ImageIcon,
  Film,
  Play,
  Pause,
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
  source?: string;
}

export interface StockLibraryVideo {
  id: number;
  tags: string;
  thumbnailUrl: string;
  previewVideoUrl: string;
  videoUrl: string;
  duration: string;
  durationSeconds: number;
  user: string;
  width: number;
  height: number;
  source?: string;
}

export interface SelectedStockVideoPayload {
  id: number;
  url: string;
  previewUrl: string;
  thumbnailUrl: string;
  duration: string;
  durationSeconds: number;
  tags: string;
  author: string;
}

interface YtStockLibraryPanelProps {
  isOpen: boolean;
  initialTab?: 'photos' | 'videos';
  selectedImageUrl?: string;
  selectedVideoUrl?: string;
  onClose: () => void;
  onSelectImage: (image: {
    id: number;
    url: string;
    previewUrl: string;
    tags: string;
    author: string;
  }) => void;
  onSelectVideo?: (video: SelectedStockVideoPayload) => void;
}

const QUICK_SEARCH_TERMS = [
  'islamic background',
  'mosque',
  'quran',
  'nature',
  'kaaba',
  'ramadan',
];

export const YtStockLibraryPanel: React.FC<YtStockLibraryPanelProps> = ({
  isOpen,
  initialTab = 'photos',
  selectedImageUrl,
  selectedVideoUrl,
  onClose,
  onSelectImage,
  onSelectVideo,
}) => {
  const [mediaTab, setMediaTab] = useState<'photos' | 'videos'>(initialTab);
  const [query, setQuery] = useState('islamic background');
  const [activeQuery, setActiveQuery] = useState('islamic background');
  const [photoResults, setPhotoResults] = useState<StockLibraryImage[]>([]);
  const [videoResults, setVideoResults] = useState<StockLibraryVideo[]>([]);
  const [providerLabel, setProviderLabel] = useState<string>('Pixabay');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [playingVideoId, setPlayingVideoId] = useState<number | null>(null);
  const [brokenVideoThumbIds, setBrokenVideoThumbIds] = useState<Record<number, boolean>>({});

  const searchSeqRef = useRef(0);
  const activeQueryRef = useRef(activeQuery);
  activeQueryRef.current = activeQuery;

  const searchStock = useCallback(
    async (searchTerm: string, tab: 'photos' | 'videos') => {
      const seq = ++searchSeqRef.current;
      const clean = searchTerm.trim() || 'islamic background';
      setActiveQuery(clean);
      setPlayingVideoId(null);
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/stock/search?type=${tab}&q=${encodeURIComponent(clean)}`,
          { headers: { Accept: 'application/json' } }
        );
        const data = await res.json().catch(() => null);
        if (seq !== searchSeqRef.current) return;

        if (!res.ok || !data?.ok) {
          if (data?.code === 'PEXELS_NOT_CONFIGURED' || data?.code === 'PIXABAY_NOT_CONFIGURED') {
            setErrorMsg(
              'PIXABAY_API_KEY পাওয়া যায়নি। Environment Variables-এ PIXABAY_API_KEY অথবা Admin Hub-এ Pixabay API Key সেট করুন।'
            );
          } else {
            setErrorMsg(data?.error || 'Could not load Stock Library media.');
          }
          if (tab === 'videos') setVideoResults([]);
          else setPhotoResults([]);
          return;
        }

        if (data?.provider) {
          setProviderLabel(String(data.provider));
        }

        if (tab === 'videos') {
          setVideoResults(Array.isArray(data.videos) ? data.videos : []);
        } else {
          setPhotoResults(Array.isArray(data.hits) ? data.hits : []);
        }
      } catch (err: any) {
        if (seq !== searchSeqRef.current) return;
        setErrorMsg(err?.message || 'Network error while fetching Stock Library.');
        if (tab === 'videos') setVideoResults([]);
        else setPhotoResults([]);
      } finally {
        if (seq === searchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (isOpen) {
      setMediaTab(initialTab);
      setPlayingVideoId(null);
      void searchStock(activeQueryRef.current || 'islamic background', initialTab);
    } else {
      setPlayingVideoId(null);
    }
  }, [isOpen, initialTab, searchStock]);

  if (!isOpen) return null;

  const handleTabSwitch = (nextTab: 'photos' | 'videos') => {
    if (nextTab === mediaTab) return;
    setMediaTab(nextTab);
    setPlayingVideoId(null);
    void searchStock(query || activeQuery || 'islamic background', nextTab);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void searchStock(query, mediaTab);
  };

  const handleChipClick = (term: string) => {
    setQuery(term);
    void searchStock(term, mediaTab);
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
        {/* Header */}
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
                Free Photos &amp; Background Videos · {providerLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Stock Library"
            className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2 Tabs (Photos | Videos) + Search + Quick Chips */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#0a1611] border-b border-emerald-500/15 space-y-2.5 shrink-0">
          {/* Segmented Photos / Videos Tabs */}
          <div
            role="tablist"
            aria-label="Stock Media Type"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0f221a] border border-emerald-500/20"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mediaTab === 'photos'}
              onClick={() => handleTabSwitch('photos')}
              className={`h-10 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                mediaTab === 'photos'
                  ? 'bg-[#16A34A] text-white shadow-sm'
                  : 'text-zinc-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span>Photos</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mediaTab === 'videos'}
              onClick={() => handleTabSwitch('videos')}
              className={`h-10 rounded-lg text-xs font-extrabold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                mediaTab === 'videos'
                  ? 'bg-[#16A34A] text-white shadow-sm'
                  : 'text-zinc-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Film className="w-4 h-4" />
              <span>Videos</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <div className="flex-1 flex items-center h-10 px-3 rounded-xl bg-[#0f221a] border border-emerald-500/25 focus-within:border-emerald-400 transition-colors">
              <Search className="w-4 h-4 text-emerald-400 shrink-0 mr-2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="islamic background, mosque, quran, nature, kaaba..."
                className="w-full bg-transparent text-xs sm:text-sm text-white placeholder:text-zinc-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-10 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Search
            </button>
          </form>

          {/* Quick Search Filter Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {QUICK_SEARCH_TERMS.map((term) => {
              const active = activeQuery.toLowerCase() === term.toLowerCase();
              return (
                <button
                  key={term}
                  type="button"
                  onClick={() => handleChipClick(term)}
                  className={`h-8 px-3 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
              <p className="text-xs font-semibold">
                {mediaTab === 'videos'
                  ? `Loading free background videos from ${providerLabel}...`
                  : `Loading free photos from ${providerLabel}...`}
              </p>
            </div>
          ) : errorMsg ? (
            <div className="p-4 rounded-2xl bg-[#0d1c15] border border-emerald-500/25 text-zinc-200 text-xs space-y-2">
              <p className="font-extrabold text-emerald-300">Stock Library Setup</p>
              <p className="leading-relaxed text-zinc-300">{errorMsg}</p>
            </div>
          ) : mediaTab === 'videos' ? (
            videoResults.length === 0 ? (
              <div className="h-60 flex flex-col items-center justify-center gap-2 text-zinc-400 text-center">
                <Film className="w-8 h-8 text-emerald-500/40" />
                <p className="text-sm font-bold text-zinc-200">No videos found</p>
                <p className="text-xs text-zinc-400">
                  Try &quot;islamic background&quot;, &quot;mosque&quot;, &quot;quran&quot;, &quot;nature&quot;, or &quot;kaaba&quot;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {videoResults.map((vid) => {
                  const isPlayingHere = playingVideoId === vid.id;
                  const isSelected = Boolean(selectedVideoUrl && selectedVideoUrl === vid.videoUrl);

                  return (
                    <div
                      key={vid.id}
                      className={`group rounded-2xl overflow-hidden bg-[#0d1c15] border transition-colors flex flex-col ${
                        isSelected
                          ? 'border-emerald-400 ring-2 ring-emerald-400/30'
                          : 'border-emerald-500/20 hover:border-emerald-400/60'
                      }`}
                    >
                      <div className="relative aspect-video bg-black overflow-hidden">
                        {isPlayingHere ? (
                          <>
                            <video
                              src={vid.previewVideoUrl || vid.videoUrl}
                              poster={vid.thumbnailUrl || undefined}
                              controls
                              autoPlay
                              muted
                              loop
                              playsInline
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => setPlayingVideoId(null)}
                              aria-label="Pause preview video"
                              className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                            >
                              <Pause className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            {vid.thumbnailUrl && !brokenVideoThumbIds[vid.id] ? (
                              <img
                                src={vid.thumbnailUrl}
                                alt={vid.tags || 'Background video'}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                onError={() =>
                                  setBrokenVideoThumbIds((prev) => ({ ...prev, [vid.id]: true }))
                                }
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <video
                                src={`${vid.previewVideoUrl || vid.videoUrl}#t=0.5`}
                                muted
                                preload="metadata"
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none" />
                            <button
                              type="button"
                              onClick={() => setPlayingVideoId(vid.id)}
                              aria-label={`Play ${vid.tags}`}
                              className="absolute inset-0 flex items-center justify-center cursor-pointer"
                            >
                              <span className="w-10 h-10 rounded-full bg-black/65 group-hover:bg-[#16A34A] border border-white/40 text-white flex items-center justify-center shadow-lg transition-colors">
                                <Play className="w-4 h-4 fill-white ml-0.5" />
                              </span>
                            </button>
                            <span className="absolute bottom-1.5 right-2 text-[11px] font-bold text-white tabular-nums drop-shadow pointer-events-none">
                              {vid.duration}
                            </span>
                          </>
                        )}

                        {isSelected && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#16A34A] text-white text-[10px] font-extrabold inline-flex items-center gap-1 shadow">
                            <Check className="w-3 h-3" />
                            Selected
                          </span>
                        )}
                      </div>

                      <div className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-zinc-100 truncate capitalize">
                            {vid.tags || 'Background Video'}
                          </p>
                          <p className="text-[10px] text-zinc-400 truncate tabular-nums">
                            {vid.user} · {vid.duration}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPlayingVideoId(null);
                            onSelectVideo?.({
                              id: vid.id,
                              url: vid.videoUrl,
                              previewUrl: vid.previewVideoUrl,
                              thumbnailUrl: vid.thumbnailUrl,
                              duration: vid.duration,
                              durationSeconds: vid.durationSeconds,
                              tags: vid.tags,
                              author: vid.user,
                            });
                            onClose();
                          }}
                          className="h-9 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] active:scale-95 text-white text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-all"
                        >
                          Use
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : photoResults.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center gap-2 text-zinc-400 text-center">
              <ImageIcon className="w-8 h-8 text-emerald-500/40" />
              <p className="text-sm font-bold text-zinc-200">No photos found</p>
              <p className="text-xs text-zinc-400">
                Try searching &quot;islamic background&quot;, &quot;mosque&quot;, &quot;quran&quot;, or &quot;kaaba&quot;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {photoResults.map((hit) => {
                const targetUrl = hit.largeImageURL || hit.webformatURL;
                const isSelected =
                  Boolean(selectedImageUrl) &&
                  (selectedImageUrl === targetUrl || selectedImageUrl === hit.webformatURL);

                return (
                  <div
                    key={hit.id}
                    className={`group rounded-2xl overflow-hidden bg-[#0d1c15] border transition-colors flex flex-col ${
                      isSelected
                        ? 'border-emerald-400 ring-2 ring-emerald-400/30'
                        : 'border-emerald-500/20 hover:border-emerald-400/60'
                    }`}
                  >
                    <div className="relative aspect-video bg-black/50 overflow-hidden">
                      <img
                        src={hit.webformatURL || hit.previewURL}
                        alt={hit.tags || 'Stock image'}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {isSelected && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#16A34A] text-white text-[10px] font-extrabold inline-flex items-center gap-1 shadow">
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
                        <p className="text-[10px] text-zinc-400 truncate">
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
                        className="h-9 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] active:scale-95 text-white text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-all"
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
