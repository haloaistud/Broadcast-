import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Megaphone, Share2, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { InviteRecord, InviteSummary } from '../types/studio';
import { buildInviteUrl, copyTextSafe, readJsonSafe } from '../utils/format';

type CardThemeId = 'studio' | 'amber' | 'indigo';
type CopyFormatId = 'short' | 'group' | 'direct';

const CARD_THEMES: Record<
  CardThemeId,
  { label: string; bgStart: string; bgEnd: string; accent: string; accentSoft: string }
> = {
  studio: {
    label: 'Studio Dark',
    bgStart: '#0B0F17',
    bgEnd: '#1E293B',
    accent: '#6366F1',
    accentSoft: 'rgba(99, 102, 241, 0.22)',
  },
  amber: {
    label: 'Amber On-Air',
    bgStart: '#14110B',
    bgEnd: '#2B1F0E',
    accent: '#F59E0B',
    accentSoft: 'rgba(245, 158, 11, 0.22)',
  },
  indigo: {
    label: 'Midnight Indigo',
    bgStart: '#0D0E21',
    bgEnd: '#1E1B4B',
    accent: '#818CF8',
    accentSoft: 'rgba(129, 140, 248, 0.25)',
  },
};

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return y;
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  lines.push(current);

  const usedWords = lines.join(' ').split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 3 && ctx.measureText(`${last}...`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    lines[lines.length - 1] = `${last}...`;
  }

  lines.slice(0, maxLines).forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
  return y + Math.min(lines.length, maxLines) * lineHeight;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export const InvitePromoModal: React.FC = () => {
  const {
    inviteModalOpen,
    inviteModalChannelId,
    closeInviteModal,
    channels,
    activeChannelId,
    authUser,
    actorHeaders,
    notify,
  } = useStudio();

  const [selectedChannelId, setSelectedChannelId] = useState<string>(activeChannelId || 'main-stage');
  const [themeId, setThemeId] = useState<CardThemeId>('studio');
  const [copyFormat, setCopyFormat] = useState<CopyFormatId>('short');
  const [customTagline, setCustomTagline] = useState('Tune in live, join the chat, and drop your questions.');
  const [inviteRecord, setInviteRecord] = useState<InviteRecord | null>(null);
  const [summary, setSummary] = useState<InviteSummary>({
    totalClicks: 0,
    totalJoins: 0,
    channelClicks: 0,
    channelJoins: 0,
  });
  const [loadingInvite, setLoadingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCopy, setCopiedCopy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (inviteModalOpen) {
      setSelectedChannelId(inviteModalChannelId || activeChannelId || 'main-stage');
      setCopiedLink(false);
      setCopiedCopy(false);
      setInviteError(null);
    }
  }, [inviteModalOpen, inviteModalChannelId, activeChannelId]);

  const channel = useMemo(
    () => channels.find(c => c.id === selectedChannelId) || channels[0] || null,
    [channels, selectedChannelId]
  );

  useEffect(() => {
    if (!inviteModalOpen || !channel) return;
    if (channel.isLive) {
      setCustomTagline('We are live right now — come watch, chat, and vote in the poll.');
    } else {
      setCustomTagline('Tune in live, join the chat, and drop your questions on Superstar Hub.');
    }
  }, [inviteModalOpen, channel?.id]);

  const ensureInviteRecord = useCallback(
    async (channelId: string, tagline?: string) => {
      setLoadingInvite(true);
      setInviteError(null);
      try {
        const res = await fetch('/api/invites/create', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...actorHeaders() },
          body: JSON.stringify({
            channelId,
            inviterName: authUser?.displayName || undefined,
            customTagline: tagline,
          }),
        });
        const data = await readJsonSafe<{ invite?: InviteRecord; summary?: InviteSummary; error?: string }>(res);
        if (!res.ok || !data?.invite) {
          setInviteError(data?.error || 'Invite tracking is temporarily unavailable. You can still share the direct link.');
          return;
        }
        setInviteRecord(data.invite);
        if (data.summary) setSummary(data.summary);
      } catch {
        setInviteError('Could not reach the invite tracker. Direct channel links still work.');
      } finally {
        setLoadingInvite(false);
      }
    },
    [actorHeaders, authUser?.displayName]
  );

  useEffect(() => {
    if (!inviteModalOpen || !channel) return;
    void ensureInviteRecord(channel.id);
  }, [inviteModalOpen, channel?.id, ensureInviteRecord]);

  const inviteUrl = useMemo(() => {
    if (!channel) return '';
    return buildInviteUrl(channel.id, inviteRecord?.code || null, authUser?.displayName || null);
  }, [channel, inviteRecord?.code, authUser?.displayName]);

  const headline = useMemo(() => {
    if (!channel) return 'Superstar Broadcast Hub';
    return channel.name;
  }, [channel]);

  const sublabel = useMemo(() => {
    if (!channel) return '';
    return channel.hostName ? `Hosted by ${channel.hostName} · ${channel.topic}` : channel.topic;
  }, [channel]);

  const promoCopy = useMemo(() => {
    if (!channel) return '';
    const statusText = channel.isLive ? 'LIVE NOW' : 'Join our room';
    const title = channel.name;
    const hostPart = channel.hostName ? ` with ${channel.hostName}` : '';
    const tag = customTagline.trim();

    if (copyFormat === 'group') {
      return `Hey everyone — ${statusText} on Superstar Broadcast Hub!\n${title}${hostPart} (${channel.topic})\n${tag}\nJoin here: ${inviteUrl}`;
    }
    if (copyFormat === 'direct') {
      return `Come hang out in "${title}" on Superstar Broadcast Hub! ${tag} ${inviteUrl}`;
    }
    return `${statusText}: ${title}${hostPart} — ${tag} ${inviteUrl}`;
  }, [channel, copyFormat, customTagline, inviteUrl]);

  // Render crisp 1200x630 shareable promo card on canvas
  useEffect(() => {
    if (!inviteModalOpen || !channel) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 1200;
    const height = 630;
    const theme = CARD_THEMES[themeId];
    let cancelled = false;

    const render = (coverImg?: HTMLImageElement | null) => {
      if (cancelled) return;
      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, theme.bgStart);
      bg.addColorStop(1, theme.bgEnd);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural radial glow
      const glow = ctx.createRadialGradient(960, 120, 40, 960, 120, 560);
      glow.addColorStop(0, theme.accentSoft);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Subtle geometric grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 1;
      for (let x = 80; x < width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      // Outer subtle border
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 22);
      ctx.stroke();

      // Right-hand artwork frame
      const artX = 770;
      const artY = 105;
      const artSize = 360;
      ctx.save();
      drawRoundedRect(ctx, artX, artY, artSize, artSize, 20);
      ctx.clip();
      if (coverImg && coverImg.naturalWidth > 0) {
        const scale = Math.max(artSize / coverImg.naturalWidth, artSize / coverImg.naturalHeight);
        const dw = coverImg.naturalWidth * scale;
        const dh = coverImg.naturalHeight * scale;
        ctx.drawImage(coverImg, artX + (artSize - dw) / 2, artY + (artSize - dh) / 2, dw, dh);
      } else {
        const artGrad = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
        artGrad.addColorStop(0, '#1E293B');
        artGrad.addColorStop(1, theme.accent);
        ctx.fillStyle = artGrad;
        ctx.fillRect(artX, artY, artSize, artSize);
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, artX, artY, artSize, artSize, 20);
      ctx.stroke();

      // Left column text
      const leftX = 76;
      const textMaxW = 640;

      // Brand header line
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 20px "DM Sans", sans-serif';
      ctx.fillText('SUPERSTAR BROADCAST HUB', leftX, 118);

      // Status kicker
      const statusLabel = channel.isLive ? 'ON AIR NOW' : 'OPEN STUDIO ROOM';
      ctx.fillStyle = channel.isLive ? '#EF4444' : theme.accent;
      ctx.beginPath();
      ctx.arc(leftX + 7, 162, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = channel.isLive ? '#FCA5A5' : '#E2E8F0';
      ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(statusLabel, leftX + 24, 169);

      // Headline
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
      const afterTitleY = drawWrappedText(ctx, headline, leftX, 240, textMaxW, 60, 3);

      // Host / topic line
      ctx.fillStyle = theme.accent;
      ctx.font = '600 24px "DM Sans", sans-serif';
      const afterHostY = drawWrappedText(ctx, sublabel, leftX, afterTitleY + 14, textMaxW, 32, 2);

      // Tagline
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '400 22px "DM Sans", sans-serif';
      drawWrappedText(ctx, customTagline.trim(), leftX, afterHostY + 18, textMaxW, 32, 2);

      // Bottom bar with CTA + URL
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(leftX, 514, width - leftX * 2, 1);

      ctx.fillStyle = theme.accent;
      drawRoundedRect(ctx, leftX, 534, 196, 44, 10);
      ctx.fill();
      ctx.fillStyle = themeId === 'amber' ? '#0B0F17' : '#FFFFFF';
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Join the Room →', leftX + 26, 562);

      const displayUrl = inviteUrl.replace(/^https?:\/\//, '');
      const clippedUrl = displayUrl.length > 62 ? `${displayUrl.slice(0, 59)}...` : displayUrl;
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 18px "JetBrains Mono", monospace';
      ctx.fillText(clippedUrl, leftX + 220, 562);
    };

    const imgSrc = '/images/superstar_app_icon_1784839923418.jpg';

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => render(img);
    img.onerror = () => render(null);
    img.src = imgSrc;

    return () => {
      cancelled = true;
    };
  }, [inviteModalOpen, channel, themeId, headline, sublabel, customTagline, inviteUrl]);

  if (!inviteModalOpen || !channel) return null;

  const handleCopyLink = async () => {
    void ensureInviteRecord(channel.id, customTagline);
    const ok = await copyTextSafe(inviteUrl);
    if (ok) {
      setCopiedLink(true);
      notify('Invite link copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } else {
      notify('Clipboard access was blocked. Select and copy the link manually.', 'error');
    }
  };

  const handleCopyPromo = async () => {
    const ok = await copyTextSafe(promoCopy);
    if (ok) {
      setCopiedCopy(true);
      notify('Promo message copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedCopy(false), 2000);
    } else {
      notify('Clipboard access was blocked. Copy the message from the box.', 'error');
    }
  };

  const handleDownloadCard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const slug = channel.id.replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
      const triggerDownload = (href: string, revoke = false) => {
        const link = document.createElement('a');
        link.href = href;
        link.download = `superstar-invite-${slug}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        if (revoke) window.setTimeout(() => URL.revokeObjectURL(href), 2000);
      };
      if (canvas.toBlob) {
        canvas.toBlob(blob => {
          if (!blob) {
            notify('Could not export the promo image.', 'error');
            return;
          }
          triggerDownload(URL.createObjectURL(blob), true);
          notify('Promo invite card downloaded.', 'success');
        }, 'image/png');
      } else {
        triggerDownload(canvas.toDataURL('image/png'));
        notify('Promo invite card downloaded.', 'success');
      }
    } catch {
      notify('Unable to export promo card in this browser.', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: `${headline} — Superstar Broadcast Hub`,
        text: customTagline.trim(),
        url: inviteUrl,
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        notify('Native share was unavailable. Copy the invite link instead.', 'info');
      }
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-promo-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-xl border border-white/10 bg-[#111827] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Megaphone className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="invite-promo-title" className="font-heading text-base font-bold text-white truncate">
                Invite &amp; Promote Channel
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Share a tracked invite link, copy-ready post, or downloadable social banner.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeInviteModal}
            aria-label="Close invite modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-5">
          {/* Channel Picker + Live Stats Metadata */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label htmlFor="invite-channel-select" className="block text-xs font-medium text-slate-300 mb-1">
                Channel to Promote
              </label>
              <select
                id="invite-channel-select"
                value={channel.id}
                onChange={e => setSelectedChannelId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              >
                {channels.map(ch => (
                  <option key={ch.id} value={ch.id}>
                    {ch.isLive ? 'LIVE · ' : ''}
                    {ch.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums shrink-0 pb-1">
              <span>
                <strong className="text-white">{summary.channelClicks}</strong> link opens
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-emerald-400">{summary.channelJoins}</strong> joined
              </span>
            </div>
          </div>

          {inviteError && (
            <p className="text-xs text-amber-300">{inviteError}</p>
          )}

          {/* Shareable Link Row */}
          <div className="space-y-1.5">
            <label htmlFor="invite-url-input" className="block text-xs font-medium text-slate-300">
              Direct Invite Link {loadingInvite ? '· syncing...' : ''}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="invite-url-input"
                type="text"
                readOnly
                value={inviteUrl}
                onFocus={e => e.currentTarget.select()}
                className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 font-mono text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Copied' : 'Copy Link'}
                </button>
                {canNativeShare && (
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.06] whitespace-nowrap"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Custom Tagline + Promo Card Preview */}
          <div className="space-y-3 border-t border-white/[0.06] pt-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Promo Banner Card (1200×630 PNG)</span>
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0B0F17] p-0.5 self-start sm:self-auto">
                {(Object.keys(CARD_THEMES) as CardThemeId[]).map(id => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setThemeId(id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                      themeId === id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {CARD_THEMES[id].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-white/10 bg-[#080B12]">
              <canvas
                ref={canvasRef}
                width={1200}
                height={630}
                aria-label="Shareable channel invite banner preview"
                className="block w-full h-auto"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={120}
                value={customTagline}
                onChange={e => setCustomTagline(e.target.value)}
                placeholder="Write a short invite line..."
                aria-label="Custom invite tagline"
                className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleDownloadCard}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/[0.12] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </button>
            </div>
          </div>

          {/* Ready-to-Post Copy Snippets */}
          <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Ready-to-Post Copy</span>
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0B0F17] p-0.5">
                {(
                  [
                    ['short', 'Short Post'],
                    ['group', 'Group Chat'],
                    ['direct', 'Direct Invite'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCopyFormat(id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                      copyFormat === id ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              readOnly
              rows={3}
              value={promoCopy}
              aria-label="Promotional invite message"
              onFocus={e => e.currentTarget.select()}
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs leading-relaxed text-slate-200 focus:border-indigo-500 focus:outline-none resize-none"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCopyPromo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.06]"
              >
                {copiedCopy ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCopy ? 'Copied Message' : 'Copy Message'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
