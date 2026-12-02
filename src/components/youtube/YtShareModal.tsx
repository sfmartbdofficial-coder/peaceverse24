import React, { useState } from 'react';
import { X, Copy, Check, Share2, MessageCircle, Globe, Film } from 'lucide-react';

export interface ShareTargetPayload {
  title: string;
  text: string;
  url: string;
  kind?: 'video' | 'short' | 'live' | 'channel';
}

interface YtShareModalProps {
  target: ShareTargetPayload | null;
  onClose: () => void;
  onShared?: () => void;
}

export const YtShareModal: React.FC<YtShareModalProps> = ({ target, onClose, onShared }) => {
  const [copied, setCopied] = useState(false);
  const [tiktokNote, setTiktokNote] = useState(false);

  if (!target) return null;

  const encodedUrl = encodeURIComponent(target.url);
  const encodedText = encodeURIComponent(`${target.text}\n${target.url}`);
  const whatsappHref = `https://wa.me/?text=${encodedText}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
  const tiktokHref = `https://www.tiktok.com/upload?lang=en`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(target.url);
      setCopied(true);
      onShared?.();
      window.setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  const handleNativeShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: target.title,
          text: target.text,
          url: target.url,
        });
        onShared?.();
      } else {
        await handleCopy();
      }
    } catch {}
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white border border-zinc-200 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl text-zinc-950"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#16A34A]/10 text-[#16A34A] flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-zinc-950 truncate">Share on Peaceverse24</h3>
              <p className="text-[11px] text-zinc-500 truncate">{target.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-600 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Share Destination Buttons: Copy Link | WhatsApp | Facebook | TikTok */}
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="p-3 rounded-2xl bg-zinc-100 hover:bg-zinc-200 flex flex-col items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span className="w-10 h-10 rounded-full bg-zinc-950 text-white flex items-center justify-center">
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </span>
            <span className="text-[11px] font-bold text-zinc-900">
              {copied ? 'Copied!' : 'Copy Link'}
            </span>
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onShared?.()}
            className="p-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 flex flex-col items-center gap-1.5 transition-colors"
          >
            <span className="w-10 h-10 rounded-full bg-[#25D366] text-white flex items-center justify-center">
              <MessageCircle className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-zinc-900">WhatsApp</span>
          </a>

          <a
            href={facebookHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onShared?.()}
            className="p-3 rounded-2xl bg-blue-50 hover:bg-blue-100 flex flex-col items-center gap-1.5 transition-colors"
          >
            <span className="w-10 h-10 rounded-full bg-[#1877F2] text-white flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-zinc-900">Facebook</span>
          </a>

          <a
            href={tiktokHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void handleCopy();
              setTiktokNote(true);
              onShared?.();
            }}
            className="p-3 rounded-2xl bg-zinc-950/5 hover:bg-zinc-950/10 flex flex-col items-center gap-1.5 transition-colors"
          >
            <span className="w-10 h-10 rounded-full bg-zinc-950 text-white flex items-center justify-center">
              <Film className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-zinc-900">TikTok</span>
          </a>
        </div>

        {tiktokNote && (
          <p className="text-[11px] font-bold text-[#16A34A] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            লিংক কপি হয়েছে! TikTok-এ পেস্ট করে শেয়ার করতে পারবেন।
          </p>
        )}

        {/* Direct Link Box */}
        <div className="flex items-center gap-2 p-2 rounded-xl bg-zinc-100 border border-zinc-200">
          <input
            type="text"
            readOnly
            value={target.url}
            className="flex-1 min-w-0 bg-transparent text-xs font-medium text-zinc-700 px-1.5 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="h-8 px-3 rounded-lg bg-zinc-950 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="w-full h-10 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>More Apps (System Share)</span>
          </button>
        )}
      </div>
    </div>
  );
};
