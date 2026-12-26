import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Lock,
  Megaphone,
  MessageCircle,
  Send,
  ShieldOff,
  ThumbsUp,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { cn, compressImageFile, formatRelativeTime } from '../lib/utils';
import type { PostCategory } from '../types';
import { CameraCaptureModal } from './CameraCaptureModal';

const CATEGORIES: PostCategory[] = [
  'Water / Plumbing',
  'Whose Car?',
  'Power / Lift',
  'Lost & Found',
  'Safety / Alert',
  'General'
];

export const SocietyFeed: React.FC<{ isAdminView?: boolean }> = ({ isAdminView = false }) => {
  const {
    state,
    addCommunityPost,
    togglePostMeToo,
    addPostComment,
    togglePostResolved,
    deleteCommunityPost,
    toggleFlatPosting,
    showToast
  } = useAppStore();

  const user = state.currentUser!;
  const myFlat = user.role === 'admin' ? 'ADMIN' : user.flatNumber || 'Resident';
  const myFlatRec = user.role === 'resident' ? state.flats.find((f) => f.flatNumber === user.flatNumber) : undefined;
  const isMuted = Boolean(myFlatRec?.postingDisabled);

  const [category, setCategory] = useState<PostCategory>('Water / Plumbing');
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<string | undefined>();
  const [showCamera, setShowCamera] = useState(false);
  const [filterCat, setFilterCat] = useState<'All' | PostCategory>('All');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const posts = (state.communityPosts || []).filter((p) =>
    filterCat === 'All' ? true : p.category === filterCat
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 720, 0.65);
      setPhoto(compressed);
      showToast('Photo compressed & attached', 'success');
    } catch {
      showToast('Could not read photo', 'alert');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    addCommunityPost({ category, body, photoDataUrl: photo });
    setBody('');
    setPhoto(undefined);
  };

  return (
    <div className="space-y-4">
      {/* Compose Broadcast Box (or Muted Notice if Admin revoked posting for this flat) */}
      {isMuted ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center">
          <Lock className="mx-auto mb-1.5 h-6 w-6 text-rose-600" />
          <p className="text-sm font-extrabold text-rose-900">Posting Disabled for Flat {myFlat}</p>
          <p className="mt-1 text-xs text-rose-700">
            {myFlatRec?.postingDisabledReason || 'The Society Admin has temporarily revoked posting access.'}
          </p>
          <p className="mt-1 text-[11px] text-slate-600">
            You can still receive gate approvals, view notices, and pay maintenance normally.
          </p>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft"
        >
        <div className="mb-2.5 flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-brand-700" />
          <h3 className="text-sm font-extrabold text-slate-900">
            {isAdminView ? 'Post to Society Feed' : 'Broadcast to Society & Admin'}
          </h3>
        </div>
        <p className="mb-3 text-[11px] text-slate-500">
          Report water/flush issues, snap a photo to ask <strong>“Whose car is this?”</strong>, or alert all neighbours.
        </p>

        {/* Category Picker */}
        <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              type="button"
              key={cat}
              onClick={() => setCategory(cat)}
              className={cn(
                'shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition',
                category === cat
                  ? 'bg-brand-700 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-600'
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        <textarea
          required
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={
            category === 'Whose Car?'
              ? 'e.g. White Swift blocking Tower A exit — whose car is this?'
              : category === 'Water / Plumbing'
              ? 'e.g. Water not coming / flush pressure low in Tower B…'
              : 'Write your message for all Dheeraj Savera residents & Admin…'
          }
          className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-600"
        />

        {photo && (
          <div className="relative mt-2 inline-block">
            <img src={photo} alt="Preview" className="max-h-36 rounded-xl object-cover ring-2 ring-brand-500" />
            <button
              type="button"
              onClick={() => setPhoto(undefined)}
              className="absolute right-1.5 top-1.5 rounded-full bg-slate-900/75 p-1 text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowCamera(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
            >
              <Camera className="h-3.5 w-3.5 text-brand-700" />
              Camera
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200">
              <Upload className="h-3.5 w-3.5 text-brand-700" />
              Photo
              <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
            </label>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-brand-800"
          >
            <Send className="h-3.5 w-3.5" />
            Broadcast Now
          </button>
        </div>
      </form>
      )}

      {/* Filter Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(['All', ...CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => setFilterCat(cat)}
            className={cn(
              'shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition',
              filterCat === cat
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Live Feed Cards */}
      {posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
          No broadcasts in this category yet.
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => {
            const isMine = post.authorEmail.toLowerCase() === user.email.toLowerCase();
            const canManage = isAdminView || user.role === 'admin' || isMine;
            const liked = post.meTooFlats.includes(myFlat);

            return (
              <div
                key={post.id}
                className={cn(
                  'rounded-2xl border bg-white p-4 shadow-soft',
                  post.resolved ? 'border-emerald-200 opacity-90' : 'border-slate-200/80'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-bold',
                          post.authorFlat === 'ADMIN'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-brand-50 text-brand-800'
                        )}
                      >
                        {post.authorFlat}
                      </span>
                      <span className="text-xs font-bold text-slate-900">{post.authorName}</span>
                      <span className="text-[10px] text-slate-400">• {formatRelativeTime(post.createdAt)}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {post.category}
                      </span>
                      {post.resolved && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" /> Resolved
                        </span>
                      )}
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      {(isAdminView || user.role === 'admin') && post.authorFlat !== 'ADMIN' && (() => {
                        const authorFlatRec = state.flats.find((f) => f.flatNumber === post.authorFlat);
                        const authorMuted = Boolean(authorFlatRec?.postingDisabled);
                        return (
                          <button
                            onClick={() => {
                              if (authorMuted) {
                                toggleFlatPosting(post.authorFlat, false);
                              } else {
                                const reason = window.prompt(`Mute posting for Flat ${post.authorFlat}? Optional reason:`, 'Irrelevant / spam posts');
                                if (reason !== null) toggleFlatPosting(post.authorFlat, true, reason);
                              }
                            }}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold',
                              authorMuted
                                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            )}
                            title={authorMuted ? 'Restore posting access' : 'Revoke posting access for this flat'}
                          >
                            <ShieldOff className="h-3 w-3" />
                            {authorMuted ? 'Unmute' : 'Mute'}
                          </button>
                        );
                      })()}
                      <button
                        onClick={() => togglePostResolved(post.id)}
                        className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100"
                      >
                        {post.resolved ? 'Reopen' : 'Resolve'}
                      </button>
                      <button
                        onClick={() => deleteCommunityPost(post.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                        title="Delete post"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-slate-800">{post.body}</p>

                {post.photoDataUrl && (
                  <a href={post.photoDataUrl} target="_blank" rel="noreferrer" className="mt-2.5 block">
                    <img
                      src={post.photoDataUrl}
                      alt={post.category}
                      className="max-h-64 w-full rounded-xl object-cover ring-1 ring-slate-200"
                    />
                  </a>
                )}

                {/* Actions */}
                <div className="mt-3 flex items-center gap-3 border-t border-slate-100 pt-2.5 text-xs">
                  <button
                    onClick={() => togglePostMeToo(post.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold transition',
                      liked ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    )}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    Me Too ({post.meTooFlats.length})
                  </button>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
                    <MessageCircle className="h-3.5 w-3.5" />
                    {(post.comments || []).length} replies
                  </span>
                </div>

                {/* Replies */}
                {(post.comments || []).length > 0 && (
                  <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-2.5">
                    {(post.comments || []).map((c) => (
                      <div key={c.id} className="text-xs">
                        <span
                          className={cn(
                            'mr-1.5 rounded px-1.5 py-0.5 text-[9px] font-extrabold',
                            c.isAdmin ? 'bg-sky-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'
                          )}
                        >
                          {c.flatNumber}
                        </span>
                        <strong className="text-slate-900">{c.authorName}:</strong>{' '}
                        <span className="text-slate-700">{c.text}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add Reply */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const text = (commentDrafts[post.id] || '').trim();
                    if (!text) return;
                    addPostComment(post.id, text);
                    setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
                  }}
                  className="mt-2.5 flex gap-2"
                >
                  <input
                    value={commentDrafts[post.id] || ''}
                    onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                    placeholder={isAdminView ? 'Reply as Admin…' : 'Reply (e.g. That’s my car, moving now)…'}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-brand-600"
                  />
                  <button className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">
                    Reply
                  </button>
                </form>
              </div>
            );
          })}
        </div>
      )}

      {showCamera && (
        <CameraCaptureModal
          onCapture={(dataUrl) => {
            setPhoto(dataUrl);
            setShowCamera(false);
            showToast('Photo snapped & compressed!', 'success');
          }}
          onClose={() => setShowCamera(false)}
        />
      )}
    </div>
  );
};
