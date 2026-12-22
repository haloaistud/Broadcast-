import crypto from 'crypto';
import fs from 'fs';
import express, { Router, Request, Response } from 'express';
import * as cheerio from 'cheerio';
import type { Server } from 'socket.io';
import type { PodcastComment, PodcastEpisode, PodcastPlaylist, UserAccount } from '../types';
import {
  MEDIA_DIR,
  normalizePodcastEpisode,
  persistPlaylists,
  persistPodcasts,
  podcastEpisodes,
  podcastPlaylists,
  requireCreatorProfile,
  resolveActorIdentity,
} from '../store';
import {
  resolveConfinedMediaPath,
  sanitizeHttpUrl,
  validatePublicFetchUrl,
  verifyCookieMutationOrigin,
} from '../security';
import {
  addPodcastChannel,
  getPodcastChannels,
  removePodcastChannel,
  searchRealPodcasts,
} from '../podcastChannels';

const ALLOWED_MEDIA_MIME: Record<string, string> = {
  'audio/webm': 'webm',
  'video/webm': 'webm',
  'video/mp4': 'mp4',
  'audio/ogg': 'ogg',
  'application/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};

const MIME_BY_EXT: Record<string, string> = {
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
};

const VALID_PODCAST_TOPICS = new Set<PodcastEpisode['topic']>([
  '#Podcasts',
  '#TechTalks',
  '#LiveMusic',
  '#Gaming',
]);

function normalizePodcastTopic(raw: unknown): PodcastEpisode['topic'] {
  const value = String(raw || '#Podcasts').trim() as PodcastEpisode['topic'];
  return VALID_PODCAST_TOPICS.has(value) ? value : '#Podcasts';
}

function safeDecodeSegment(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function parseDurationToSeconds(raw: string): number {
  const clean = raw.trim();
  if (!clean) return 1800;
  if (/^\d+$/.test(clean)) return Math.max(30, Number(clean));
  const parts = clean.split(':').map(Number);
  if (parts.some(n => !Number.isFinite(n))) return 1800;
  if (parts.length === 3) return Math.max(30, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.max(30, parts[0] * 60 + parts[1]);
  return 1800;
}

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchFeedXmlSafely(initialUrl: string): Promise<{ xml: string; finalUrl: string }> {
  let currentUrl = await validatePublicFetchUrl(initialUrl);
  for (let hop = 0; hop < 3; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SuperstarBroadcastHub/1.0 (+RSS-Import)',
          Accept: 'application/rss+xml, application/xml, text/xml, */*',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error('Redirect response missing location header.');
        const nextUrl = new URL(loc, currentUrl);
        currentUrl = await validatePublicFetchUrl(nextUrl.toString());
        continue;
      }
      if (!res.ok) {
        throw new Error(`Feed server returned status ${res.status}.`);
      }
      const reader = res.body?.getReader();
      if (!reader) {
        const text = await res.text();
        return { xml: text.slice(0, 2_500_000), finalUrl: currentUrl.toString() };
      }
      const chunks: Uint8Array[] = [];
      let total = 0;
      const maxBytes = 2_500_000;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            throw new Error('RSS feed exceeds 2.5 MB size limit.');
          }
          chunks.push(value);
        }
      }
      return {
        xml: Buffer.concat(chunks).toString('utf8'),
        finalUrl: currentUrl.toString(),
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects while fetching RSS feed.');
}

const uploadWindowByUser = new Map<string, number[]>();
const UPLOAD_RATE_LIMIT_MAX = 25;
const UPLOAD_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

export function createPodcastsRouter(io: Server): Router {
  const router = Router();

  // Real binary media upload (recorded microphone clips, live broadcast recordings, or audio files)
  router.post(
    '/media/upload',
    requireCreatorProfile,
    express.raw({
      type: ['audio/*', 'video/webm', 'video/mp4', 'application/ogg'],
      limit: '40mb',
    }),
    (req: Request, res: Response) => {
      const authUser = (req as any).authUser as UserAccount | undefined;
      const actorKey = authUser?.id || req.ip || 'anon';
      const now = Date.now();
      const recent = (uploadWindowByUser.get(actorKey) || []).filter(
        ts => now - ts < UPLOAD_RATE_LIMIT_WINDOW_MS
      );
      if (recent.length >= UPLOAD_RATE_LIMIT_MAX) {
        res.status(429).json({ error: 'Upload rate limit exceeded. Please try again later.' });
        return;
      }

      const rawContentType = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const ext = ALLOWED_MEDIA_MIME[rawContentType];
      if (!ext) {
        res.status(415).json({ error: 'Unsupported media Content-Type.' });
        return;
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Audio or video recording payload is empty.' });
        return;
      }

      recent.push(now);
      uploadWindowByUser.set(actorKey, recent);

      const filename = `rec-${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
      const targetPath = resolveConfinedMediaPath(MEDIA_DIR, filename);
      if (!targetPath) {
        res.status(400).json({ error: 'Invalid media target filename.' });
        return;
      }
      fs.writeFileSync(targetPath, req.body);
      res.status(201).json({
        url: `/api/media/${encodeURIComponent(filename)}`,
        filename,
        size: req.body.length,
        mimeType: rawContentType,
      });
    }
  );

  // Real media streaming with HTTP Range support for audio scrubbing
  router.get('/media/:filename', (req: Request, res: Response) => {
    const rawFilename = Array.isArray(req.params.filename)
      ? req.params.filename[0] || ''
      : String(req.params.filename || '');
    const safePath = resolveConfinedMediaPath(MEDIA_DIR, rawFilename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }
    const stat = fs.statSync(safePath);
    const ext = safePath.slice(safePath.lastIndexOf('.')).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      const start = match[1] ? Math.max(0, parseInt(match[1], 10)) : Math.max(0, stat.size - parseInt(match[2] || '0', 10));
      const end =
        match[1] && match[2]
          ? Math.min(stat.size - 1, parseInt(match[2], 10))
          : stat.size - 1;
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= stat.size || end < start) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
      });
      const stream = fs.createReadStream(safePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
    });
    const stream = fs.createReadStream(safePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    stream.pipe(res);
  });

  // Real public RSS/Atom Podcast Channels & live directory search
  router.get('/podcast-channels', async (req: Request, res: Response) => {
    try {
      const refresh = String(req.query?.refresh || '') === '1';
      const items = await getPodcastChannels(refresh);
      res.json({ channels: items });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to load podcast channels.' });
    }
  });

  router.get('/podcast-channels/search', async (req: Request, res: Response) => {
    try {
      const q = String(req.query?.q || '').trim();
      if (q.length < 2) {
        res.json({ results: [] });
        return;
      }
      const results = await searchRealPodcasts(q);
      res.json({ results });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Podcast directory search failed.' });
    }
  });

  router.post('/podcast-channels', requireCreatorProfile, async (req: Request, res: Response) => {
    try {
      const feedUrl = String(req.body?.feedUrl || '').trim();
      const topic = normalizePodcastTopic(req.body?.topic);
      const channel = await addPodcastChannel({ feedUrl, topic });
      res.status(201).json({ channel });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to add podcast RSS channel.' });
    }
  });

  router.delete('/podcast-channels/:id', requireCreatorProfile, (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim().slice(0, 64);
    const removed = removePodcastChannel(id);
    if (!removed) {
      res.status(404).json({ error: 'Podcast channel not found.' });
      return;
    }
    res.json({ success: true, id });
  });

  router.post('/podcast-channels/save-episode', requireCreatorProfile, (req: Request, res: Response) => {
    const title = String(req.body?.title || '').trim().slice(0, 140);
    const showName = String(req.body?.showName || 'Podcast Channel').trim().slice(0, 60);
    const host = String(req.body?.host || showName).trim().slice(0, 60);
    const audioUrl = sanitizeHttpUrl(req.body?.audioUrl);
    if (!title || !audioUrl) {
      res.status(400).json({ error: 'Episode title and valid public audio URL are required.' });
      return;
    }
    const existing = podcastEpisodes.find(ep => ep.audioUrl === audioUrl);
    if (existing) {
      res.json({ episode: existing, alreadySaved: true });
      return;
    }
    const topic = normalizePodcastTopic(req.body?.topic);
    const coverUrl =
      sanitizeHttpUrl(req.body?.coverUrl) || '/images/podcast_founders_desk_1796120451161.jpg';
    const feedUrl = sanitizeHttpUrl(req.body?.feedUrl);
    const publishedAt = String(req.body?.publishedAt || new Date().toISOString().split('T')[0]).slice(0, 20);
    const summary = String(req.body?.summary || '').trim().slice(0, 320);
    const durationSeconds = Math.max(10, Number(req.body?.durationSeconds) || 300);
    const nextNumber =
      podcastEpisodes.reduce((max, ep) => Math.max(max, ep.episodeNumber || 0), 0) + 1;

    const savedEp = normalizePodcastEpisode({
      id: `rss-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      episodeNumber: nextNumber,
      showName,
      title,
      host,
      guest: 'RSS Channel Episode',
      topic,
      publishedAt,
      durationSeconds,
      plays: 0,
      likes: 0,
      likedBy: [],
      comments: [],
      coverUrl,
      summary: summary || `Saved from ${showName}.`,
      chapters: [{ timeSec: 0, label: 'Start Episode' }],
      transcriptExcerpt: summary.slice(0, 220) || `Streaming audio directly from ${showName}.`,
      audioUrl,
      sourceFeedUrl: feedUrl,
    });
    podcastEpisodes.unshift(savedEp);
    persistPodcasts();
    io.emit('podcasts:added', savedEp);
    res.status(201).json({ episode: savedEp, alreadySaved: false });
  });

  router.get('/podcasts', (req: Request, res: Response) => {
    const actor = resolveActorIdentity(req);
    const topicFilter = String(req.query?.topic || 'all').trim();
    const playlistFilter = String(req.query?.playlist || 'all').trim();
    const query = String(req.query?.q || '').trim().toLowerCase();
    const sortBy = String(req.query?.sort || 'newest').trim();

    let list = [...podcastEpisodes];
    if (topicFilter && topicFilter !== 'all') {
      list = list.filter(ep => ep.topic === topicFilter);
    }
    if (playlistFilter && playlistFilter !== 'all') {
      const pl = podcastPlaylists.find(p => p.id === playlistFilter && p.ownerId === actor.id);
      if (pl) {
        const idSet = new Set(pl.episodeIds);
        list = list.filter(ep => idSet.has(ep.id));
      } else {
        list = [];
      }
    }
    if (query) {
      list = list.filter(
        ep =>
          ep.title.toLowerCase().includes(query) ||
          ep.showName.toLowerCase().includes(query) ||
          ep.host.toLowerCase().includes(query) ||
          ep.guest.toLowerCase().includes(query) ||
          ep.summary.toLowerCase().includes(query)
      );
    }
    if (sortBy === 'plays') {
      list.sort((a, b) => b.plays - a.plays);
    } else if (sortBy === 'likes') {
      list.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    } else if (sortBy === 'duration') {
      list.sort((a, b) => b.durationSeconds - a.durationSeconds);
    } else {
      list.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    }

    const totalPlays = podcastEpisodes.reduce((sum, ep) => sum + (ep.plays || 0), 0);
    const totalLikes = podcastEpisodes.reduce((sum, ep) => sum + (ep.likes || 0), 0);
    const totalDurationSeconds = podcastEpisodes.reduce(
      (sum, ep) => sum + (ep.durationSeconds || 0),
      0
    );
    const uniqueShows = new Set(podcastEpisodes.map(ep => ep.showName)).size;

    const actorPlaylists = podcastPlaylists.filter(pl => pl.ownerId === actor.id);
    const episodesWithActorFlags = list.map(ep => ({
      ...ep,
      likedByMe: Array.isArray(ep.likedBy) ? ep.likedBy.includes(actor.id) : false,
    }));

    res.json({
      episodes: episodesWithActorFlags,
      playlists: actorPlaylists,
      summary: {
        totalEpisodes: podcastEpisodes.length,
        uniqueShows,
        totalPlays,
        totalLikes,
        totalHours: Number((totalDurationSeconds / 3600).toFixed(1)),
      },
    });
  });

  // Import real public RSS/Atom podcast feeds
  router.post('/podcasts/import-rss', requireCreatorProfile, async (req: Request, res: Response) => {
    const feedUrl = String(req.body?.feedUrl || '').trim();
    const topic = normalizePodcastTopic(req.body?.topic);
    const limit = Math.min(10, Math.max(1, Number(req.body?.limit) || 5));

    if (!feedUrl) {
      res.status(400).json({ error: 'RSS feed URL is required.' });
      return;
    }

    try {
      const { xml, finalUrl } = await fetchFeedXmlSafely(feedUrl);
      const $ = cheerio.load(xml, { xmlMode: true });
      const showTitle =
        $('channel > title').first().text().trim().slice(0, 60) ||
        $('feed > title').first().text().trim().slice(0, 60) ||
        'Imported Podcast';
      const showAuthor =
        $('channel > itunes\\:author').first().text().trim().slice(0, 50) ||
        $('channel > author').first().text().trim().slice(0, 50) ||
        $('feed > author > name').first().text().trim().slice(0, 50) ||
        showTitle;
      const channelCoverRaw =
        $('channel > itunes\\:image').attr('href') ||
        $('channel > image > url').first().text().trim() ||
        $('feed > logo').first().text().trim() ||
        $('feed > icon').first().text().trim() ||
        '';
      const channelCover =
        sanitizeHttpUrl(channelCoverRaw) || '/images/podcast_founders_desk_1796120451161.jpg';

      const rssItems = $('channel > item').toArray().slice(0, limit);
      const atomEntries = rssItems.length === 0 ? $('feed > entry').toArray().slice(0, limit) : [];
      const items = rssItems.length > 0 ? rssItems : atomEntries;
      const isAtom = rssItems.length === 0 && atomEntries.length > 0;

      if (items.length === 0) {
        res.status(400).json({ error: 'No playable podcast items found in that RSS/Atom feed.' });
        return;
      }

      const added: PodcastEpisode[] = [];
      let nextNumber = podcastEpisodes.reduce(
        (max, ep) => Math.max(max, ep.episodeNumber || 0),
        0
      );

      for (const node of items) {
        const el = $(node);
        const title = el.find('title').first().text().trim().slice(0, 140);
        const enclosureAttr = isAtom
          ? el.find('link[rel="enclosure"]').attr('href') ||
            el
              .find('link')
              .toArray()
              .map(lnk => $(lnk))
              .find(lnk => (lnk.attr('type') || '').startsWith('audio/'))
              ?.attr('href')
          : el.find('enclosure').attr('url');
        const enclosureUrl = sanitizeHttpUrl(enclosureAttr);
        if (!title || !enclosureUrl) continue;

        if (podcastEpisodes.some(existing => existing.audioUrl === enclosureUrl)) {
          continue;
        }

        nextNumber += 1;
        const pubRaw = isAtom
          ? el.find('published').first().text().trim() || el.find('updated').first().text().trim()
          : el.find('pubDate').first().text().trim();
        const pubDate = pubRaw ? new Date(pubRaw) : new Date();
        const publishedAt = Number.isNaN(pubDate.getTime())
          ? new Date().toISOString().split('T')[0]
          : pubDate.toISOString().split('T')[0];

        const rawDesc = isAtom
          ? el.find('summary').first().text().trim() || el.find('content').first().text().trim()
          : el.find('itunes\\:summary').first().text().trim() ||
            el.find('description').first().text().trim() ||
            '';
        const cleanSummary = stripHtmlTags(rawDesc).slice(0, 320);
        const durationRaw = el.find('itunes\\:duration').first().text().trim();
        const itemCover =
          sanitizeHttpUrl(el.find('itunes\\:image').attr('href')) || channelCover;
        const itemHost =
          el.find('itunes\\:author').first().text().trim().slice(0, 50) ||
          el.find('author > name').first().text().trim().slice(0, 50) ||
          showAuthor;

        const episode = normalizePodcastEpisode({
          id: `rss-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
          episodeNumber: nextNumber,
          showName: showTitle,
          title,
          host: itemHost,
          guest: isAtom ? 'Atom Feed Episode' : 'RSS Feed Episode',
          topic,
          publishedAt,
          durationSeconds: parseDurationToSeconds(durationRaw),
          plays: 0,
          likes: 0,
          likedBy: [],
          comments: [],
          coverUrl: itemCover,
          summary: cleanSummary || `Imported from ${showTitle} feed.`,
          chapters: [{ timeSec: 0, label: 'Start Episode' }],
          transcriptExcerpt: cleanSummary.slice(0, 220) || `Streaming audio directly from ${showTitle}.`,
          audioUrl: enclosureUrl,
          sourceFeedUrl: finalUrl,
        });

        podcastEpisodes.unshift(episode);
        added.push(episode);
      }

      if (added.length === 0) {
        res.status(400).json({
          error: 'No new episodes with valid audio enclosures were found in this feed.',
        });
        return;
      }

      persistPodcasts();
      io.emit('podcasts:added', added[0]);
      res.status(201).json({ importedCount: added.length, episodes: added });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to import RSS podcast feed.' });
    }
  });

  router.post('/podcasts/:id/play', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const ep = podcastEpisodes.find(item => item.id === id);
    if (!ep) {
      res.status(404).json({ error: 'Podcast episode not found.' });
      return;
    }
    ep.plays += 1;
    persistPodcasts();
    io.emit('podcasts:updated', { episodeId: ep.id, plays: ep.plays, likes: ep.likes });
    res.json({ episode: ep });
  });

  router.post('/podcasts/:id/like', (req: Request, res: Response) => {
    if (!verifyCookieMutationOrigin(req, res)) return;
    const actor = resolveActorIdentity(req);
    const id = String(req.params.id || '');
    const ep = podcastEpisodes.find(item => item.id === id);
    if (!ep) {
      res.status(404).json({ error: 'Podcast episode not found.' });
      return;
    }
    if (!Array.isArray(ep.likedBy)) ep.likedBy = [];
    const existingIdx = ep.likedBy.indexOf(actor.id);
    let liked = false;
    if (existingIdx >= 0) {
      ep.likedBy.splice(existingIdx, 1);
      liked = false;
    } else {
      ep.likedBy.push(actor.id);
      liked = true;
    }
    ep.likes = ep.likedBy.length;
    persistPodcasts();
    io.emit('podcasts:updated', { episodeId: ep.id, plays: ep.plays, likes: ep.likes });
    res.json({ episode: { ...ep, likedByMe: liked }, liked });
  });

  router.get('/podcasts/:id/comments', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const ep = podcastEpisodes.find(item => item.id === id);
    if (!ep) {
      res.status(404).json({ error: 'Podcast episode not found.' });
      return;
    }
    res.json({ comments: ep.comments || [] });
  });

  router.post('/podcasts/:id/comments', (req: Request, res: Response) => {
    if (!verifyCookieMutationOrigin(req, res)) return;
    const actor = resolveActorIdentity(req);
    const id = String(req.params.id || '');
    const ep = podcastEpisodes.find(item => item.id === id);
    if (!ep) {
      res.status(404).json({ error: 'Podcast episode not found.' });
      return;
    }
    const text = String(req.body?.text || '').trim().slice(0, 400);
    if (!text) {
      res.status(400).json({ error: 'Comment text cannot be empty.' });
      return;
    }
    if (!Array.isArray(ep.comments)) ep.comments = [];
    const comment: PodcastComment = {
      id: `cmt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      episodeId: ep.id,
      authorId: actor.id,
      authorName: actor.name,
      authorAvatarColor: actor.avatarColor,
      text,
      createdAt: new Date().toISOString(),
    };
    ep.comments.unshift(comment);
    if (ep.comments.length > 100) ep.comments = ep.comments.slice(0, 100);
    persistPodcasts();
    io.emit('podcasts:commented', { episodeId: ep.id, comment, comments: ep.comments });
    io.emit('podcasts:updated', { episodeId: ep.id, plays: ep.plays, likes: ep.likes });
    res.status(201).json({ comment, comments: ep.comments });
  });

  router.get('/playlists', (req: Request, res: Response) => {
    const actor = resolveActorIdentity(req);
    const playlists = podcastPlaylists.filter(pl => pl.ownerId === actor.id);
    res.json({ playlists });
  });

  router.post('/playlists', (req: Request, res: Response) => {
    if (!verifyCookieMutationOrigin(req, res)) return;
    const actor = resolveActorIdentity(req);
    const name = String(req.body?.name || '').trim().slice(0, 60);
    if (name.length < 2) {
      res.status(400).json({ error: 'Playlist name must be at least 2 characters.' });
      return;
    }
    const initialEpisodeId = String(req.body?.episodeId || '').trim();
    const episodeIds =
      initialEpisodeId && podcastEpisodes.some(e => e.id === initialEpisodeId)
        ? [initialEpisodeId]
        : [];
    const playlist: PodcastPlaylist = {
      id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      ownerId: actor.id,
      ownerName: actor.name,
      name,
      episodeIds,
      createdAt: new Date().toISOString(),
    };
    podcastPlaylists.unshift(playlist);
    persistPlaylists();
    io.emit('playlists:updated', { ownerId: actor.id });
    res.status(201).json({ playlist });
  });

  router.post('/playlists/:id/episodes', (req: Request, res: Response) => {
    if (!verifyCookieMutationOrigin(req, res)) return;
    const actor = resolveActorIdentity(req);
    const plId = String(req.params.id || '');
    const playlist = podcastPlaylists.find(p => p.id === plId);
    if (!playlist) {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }
    if (playlist.ownerId !== actor.id) {
      res.status(403).json({ error: 'You do not have permission to edit this playlist.' });
      return;
    }
    const episodeId = String(req.body?.episodeId || '').trim();
    if (!podcastEpisodes.some(e => e.id === episodeId)) {
      res.status(404).json({ error: 'Episode not found.' });
      return;
    }
    const exists = playlist.episodeIds.includes(episodeId);
    if (exists) {
      playlist.episodeIds = playlist.episodeIds.filter(id => id !== episodeId);
    } else {
      playlist.episodeIds.push(episodeId);
    }
    persistPlaylists();
    io.emit('playlists:updated', { ownerId: actor.id });
    res.json({ playlist, saved: !exists });
  });

  router.delete('/playlists/:id', (req: Request, res: Response) => {
    if (!verifyCookieMutationOrigin(req, res)) return;
    const actor = resolveActorIdentity(req);
    const plId = String(req.params.id || '');
    const idx = podcastPlaylists.findIndex(p => p.id === plId);
    if (idx < 0) {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }
    if (podcastPlaylists[idx].ownerId !== actor.id) {
      res.status(403).json({ error: 'You do not have permission to delete this playlist.' });
      return;
    }
    podcastPlaylists.splice(idx, 1);
    persistPlaylists();
    io.emit('playlists:updated', { ownerId: actor.id });
    res.json({ success: true });
  });

  router.post('/podcasts', requireCreatorProfile, (req: Request, res: Response) => {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const showName = String(req.body?.showName || 'Creator Studio').trim().slice(0, 60);
    const guest = String(req.body?.guest || 'Solo Host').trim().slice(0, 60);
    const summary = String(req.body?.summary || '').trim().slice(0, 320);
    const topic = normalizePodcastTopic(req.body?.topic);
    const durationSecondsInput = Number(req.body?.durationSeconds);
    const durationSeconds =
      Number.isFinite(durationSecondsInput) && durationSecondsInput > 0
        ? Math.min(14400, Math.max(5, Math.round(durationSecondsInput)))
        : Math.min(240, Math.max(1, Number(req.body?.durationMinutes) || 25)) * 60;

    if (title.length < 3) {
      res.status(400).json({ error: 'Episode title must be at least 3 characters.' });
      return;
    }

    const audioUrlInput = String(req.body?.audioUrl || '').trim();
    let safeAudioUrl: string | undefined;
    if (audioUrlInput) {
      if (audioUrlInput.startsWith('/api/media/')) {
        const decoded = safeDecodeSegment(audioUrlInput.slice('/api/media/'.length));
        if (decoded && resolveConfinedMediaPath(MEDIA_DIR, decoded)) {
          safeAudioUrl = audioUrlInput;
        }
      } else {
        safeAudioUrl = sanitizeHttpUrl(audioUrlInput);
      }
      if (!safeAudioUrl) {
        res.status(400).json({ error: 'Audio URL must be a valid HTTP/HTTPS or studio media path.' });
        return;
      }
    }

    const authUser = (req as any).authUser as UserAccount;
    const coverByTopic: Record<string, string> = {
      '#TechTalks': '/images/podcast_tech_studio_1796120450709.jpg',
      '#LiveMusic': '/images/podcast_music_vinyl_1796120449076.jpg',
      '#Podcasts': '/images/podcast_founders_desk_1796120451161.jpg',
      '#Gaming': '/images/podcast_tech_studio_1796120450709.jpg',
    };

    const nextNumber =
      podcastEpisodes.reduce((max, ep) => Math.max(max, ep.episodeNumber || 0), 0) + 1;
    const newEpisode: PodcastEpisode = {
      id: `pod-${Date.now().toString(36)}`,
      episodeNumber: nextNumber,
      showName: showName || 'Creator Studio',
      title,
      host: authUser.displayName || 'Creator',
      guest: guest || 'Solo Host',
      topic,
      publishedAt: new Date().toISOString().split('T')[0],
      durationSeconds,
      plays: 0,
      likes: 0,
      likedBy: [],
      comments: [],
      coverUrl: coverByTopic[topic] || '/images/podcast_founders_desk_1796120451161.jpg',
      summary: summary || `Recorded live on Superstar Broadcast Hub by ${authUser.displayName}.`,
      chapters: [
        { timeSec: 0, label: 'Opening & Channel Check' },
        ...(durationSeconds >= 90
          ? [{ timeSec: Math.round(durationSeconds * 0.35), label: 'Main Discussion' }]
          : []),
      ],
      transcriptExcerpt: `${authUser.displayName}: ${title}`,
      audioUrl: safeAudioUrl,
    };

    podcastEpisodes.unshift(newEpisode);
    persistPodcasts();
    io.emit('podcasts:added', newEpisode);
    res.status(201).json({ episode: { ...newEpisode, likedByMe: false } });
  });

  return router;
}
