import React, { useState } from 'react';
import { MessageCircle, Send, ThumbsUp, CornerDownRight, Trash2, Lock, User } from 'lucide-react';
import { PostComment, UserProfile } from '../../types';
import { isDefaultGeneratedAvatar } from '../../lib/firebase';

function getAvatarInitial(name?: string, email?: string): string {
  const cleanName = (name || '').trim();
  if (
    cleanName &&
    cleanName.toLowerCase() !== 'member' &&
    cleanName.toLowerCase() !== 'user' &&
    cleanName.toLowerCase() !== 'guest'
  ) {
    const ch = cleanName.replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, '').charAt(0);
    if (ch) return ch.toUpperCase();
  }
  const cleanEmail = (email || '').trim();
  if (cleanEmail) {
    const ch = cleanEmail.replace(/[^a-zA-Z0-9]/g, '').charAt(0);
    if (ch) return ch.toUpperCase();
  }
  return '';
}

const CommentAvatar: React.FC<{
  avatar?: string;
  name?: string;
  email?: string;
  sizeClass?: string;
}> = ({ avatar, name, email, sizeClass = 'w-8 h-8' }) => {
  const hasReal = Boolean(avatar && !isDefaultGeneratedAvatar(avatar));
  const initial = getAvatarInitial(name, email);

  if (hasReal) {
    return (
      <img
        src={avatar}
        alt={name || 'User'}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-zinc-100`}
      />
    );
  }
  if (initial) {
    return (
      <span
        className={`${sizeClass} rounded-full bg-[#16A34A] text-white text-xs font-extrabold flex items-center justify-center shrink-0`}
      >
        {initial}
      </span>
    );
  }
  return (
    <span
      className={`${sizeClass} rounded-full bg-zinc-200 text-zinc-600 flex items-center justify-center shrink-0`}
    >
      <User className="w-4 h-4" />
    </span>
  );
};

interface YtCommentsPanelProps {
  comments: PostComment[];
  userProfile: UserProfile;
  commentsEnabled?: boolean;
  isContentOwner?: boolean;
  onAddComment: (text: string) => void;
  onReplyComment?: (parentCommentId: string, text: string) => void;
  onLikeComment?: (commentId: string) => void;
  onDeleteComment?: (commentId: string) => void;
  compact?: boolean;
}

export const YtCommentsPanel: React.FC<YtCommentsPanelProps> = ({
  comments,
  userProfile,
  commentsEnabled = true,
  isContentOwner = false,
  onAddComment,
  onReplyComment,
  onLikeComment,
  onDeleteComment,
  compact = false,
}) => {
  const [commentText, setCommentText] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean) return;
    onAddComment(clean);
    setCommentText('');
  };

  const handleReplySubmit = (parentId: string, e: React.FormEvent) => {
    e.preventDefault();
    const clean = replyText.trim();
    if (!clean) return;
    onReplyComment?.(parentId, clean);
    setReplyText('');
    setReplyingToId(null);
  };

  const canDelete = (c: PostComment) => {
    if (isContentOwner) return true;
    if (c.authorId && userProfile.id && c.authorId === userProfile.id) return true;
    return c.author.trim().toLowerCase() === (userProfile.name || '').trim().toLowerCase();
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'pt-2 space-y-3'}>
      {!compact && (
        <div className="flex items-center gap-2 text-sm font-extrabold text-zinc-950">
          <MessageCircle className="w-4 h-4 text-[#16A34A]" />
          <span>Comments ({comments.length})</span>
        </div>
      )}

      {!commentsEnabled ? (
        <div className="p-3 rounded-2xl bg-zinc-100 border border-zinc-200 text-xs font-bold text-zinc-600 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>এই চ্যানেলের কমেন্ট বন্ধ করা আছে (Comments are turned off).</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <CommentAvatar
            avatar={userProfile.channelAvatar || userProfile.avatar}
            name={userProfile.channelName || userProfile.name}
            email={userProfile.email}
            sizeClass="w-8 h-8"
          />
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Write a peaceful comment..."
            className="flex-1 h-10 px-3.5 rounded-full bg-zinc-100 border border-zinc-200 text-xs text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:border-[#16A34A] focus:bg-white"
          />
          <button
            type="submit"
            disabled={!commentText.trim()}
            className="w-10 h-10 rounded-full bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Post comment"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      )}

      <div className="space-y-3 pt-1">
        {comments.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">Be the first to share a peaceful comment.</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="space-y-2">
              <div className="flex items-start gap-2.5">
                <CommentAvatar avatar={c.avatar} name={c.author} sizeClass="w-8 h-8 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="bg-zinc-50 border border-zinc-200/80 rounded-2xl px-3 py-2">
                    <p className="text-xs font-bold text-zinc-900">
                      {c.author} <span className="font-normal text-zinc-400">· {c.timeAgo}</span>
                    </p>
                    <p className="text-xs text-zinc-800 mt-0.5 leading-relaxed break-words">
                      {c.text}
                    </p>
                  </div>

                  {/* Comment actions: Like | Reply | Delete */}
                  <div className="flex items-center gap-3 px-2 pt-1 text-[11px] font-bold text-zinc-500">
                    {onLikeComment && (
                      <button
                        type="button"
                        onClick={() => onLikeComment(c.id)}
                        className={`inline-flex items-center gap-1 cursor-pointer ${
                          c.isLiked ? 'text-[#DC2626]' : 'hover:text-zinc-900'
                        }`}
                      >
                        <ThumbsUp className={`w-3.5 h-3.5 ${c.isLiked ? 'fill-[#DC2626]' : ''}`} />
                        <span>{c.likes > 0 ? c.likes : 'Like'}</span>
                      </button>
                    )}

                    {commentsEnabled && onReplyComment && (
                      <button
                        type="button"
                        onClick={() => setReplyingToId((cur) => (cur === c.id ? null : c.id))}
                        className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                      >
                        <CornerDownRight className="w-3.5 h-3.5" />
                        <span>Reply</span>
                      </button>
                    )}

                    {onDeleteComment && canDelete(c) && (
                      <button
                        type="button"
                        onClick={() => onDeleteComment(c.id)}
                        className="inline-flex items-center gap-1 text-red-500 hover:text-[#DC2626] cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  {/* Inline Reply Box */}
                  {replyingToId === c.id && (
                    <form
                      onSubmit={(e) => handleReplySubmit(c.id, e)}
                      className="mt-2 flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={`Reply to ${c.author}...`}
                        className="flex-1 h-8 px-3 rounded-full bg-zinc-100 border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:border-[#16A34A]"
                      />
                      <button
                        type="submit"
                        disabled={!replyText.trim()}
                        className="h-8 px-3 rounded-full bg-[#16A34A] text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Reply
                      </button>
                    </form>
                  )}

                  {/* Nested Replies */}
                  {c.replies && c.replies.length > 0 && (
                    <div className="mt-2 pl-3 border-l-2 border-zinc-200 space-y-2">
                      {c.replies.map((r) => (
                        <div key={r.id} className="flex items-start gap-2">
                          <img
                            src={r.avatar || '/icon-192.png'}
                            alt={r.author}
                            className="w-6 h-6 rounded-full object-cover shrink-0 mt-0.5"
                          />
                          <div className="flex-1 min-w-0 bg-zinc-50 rounded-xl px-2.5 py-1.5 border border-zinc-200/70">
                            <p className="text-[11px] font-bold text-zinc-900">
                              {r.author}{' '}
                              <span className="font-normal text-zinc-400">· {r.timeAgo}</span>
                            </p>
                            <p className="text-xs text-zinc-800 break-words">{r.text}</p>
                            <div className="flex items-center gap-3 pt-1 text-[10px] font-bold text-zinc-500">
                              {onLikeComment && (
                                <button
                                  type="button"
                                  onClick={() => onLikeComment(r.id)}
                                  className={`inline-flex items-center gap-1 cursor-pointer ${
                                    r.isLiked ? 'text-[#DC2626]' : 'hover:text-zinc-900'
                                  }`}
                                >
                                  <ThumbsUp className={`w-3 h-3 ${r.isLiked ? 'fill-[#DC2626]' : ''}`} />
                                  <span>{r.likes > 0 ? r.likes : 'Like'}</span>
                                </button>
                              )}
                              {onDeleteComment && canDelete(r) && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteComment(r.id)}
                                  className="inline-flex items-center gap-1 text-red-500 cursor-pointer ml-auto"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
