import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';
import type { PodcastChannelEpisode, PodcastChannelItem, PodcastSearchResult } from '../src/types/studio';
import { sanitizeHttpUrl, validatePublicFetchUrl } from './security';
import { DATA_DIR } from './store';

const CHANNELS_STORE_FILE = path.join(DATA_DIR, 'podcast-channels.json');
const FEED_CACHE_TTL_MS =
  Math.max(1, Math.min(60, Number(process.env.PODCAST_CACHE_TTL_MIN) || 10)) * 60 * 1000;
const MAX_FEED_BYTES = 2_500_000;
const MAX_EPISODES_PER_CHANNEL = 8;

interface SavedPodcastChannelRef {
  id: string;
  feedUrl: string;
  topic: PodcastChannelItem['topic'];
  titleHint?: string;
  isDefault: boolean;
}

const LEGACY_DEFAULT_IDS = new Set([
  'npr-news-now',
  'planet-money',
  'syntax-fm',
  'bbc-global-news',
]);

export const DEFAULT_REAL_PODCAST_FEEDS: SavedPodcastChannelRef[] = [
  {
    id: 'the-breakfast-club',
    feedUrl:
      'https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/a6620428-68fa-4b5d-a5af-ae33005f660f/0660e13d-8aa3-45f5-90ef-ae33005f6621/podcast.rss',
    topic: '#Podcasts',
    titleHint: 'The Breakfast Club',
    isDefault: true,
  },
  {
    id: 'club-shay-shay',
    feedUrl:
      'https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/817afed1-6d6f-4567-815b-b06c00f6ca9b/4c89ab15-4df5-4d00-829a-b06c00f6caeb/podcast.rss',
    topic: '#Podcasts',
    titleHint: 'Club Shay Shay',
    isDefault: true,
  },
  {
    id: 'drink-champs',
    feedUrl:
      'https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/9ff2dac3-12fd-4561-b512-ae33005f64f5/df6d181a-09ea-4bf2-adc6-ae33005f650d/podcast.rss',
    topic: '#LiveMusic',
    titleHint: 'Drink Champs',
    isDefault: true,
  },
  {
    id: 'rupaul-squirrel-friends',
    feedUrl: 'https://feeds.megaphone.fm/QCD5436496893',
    topic: '#Podcasts',
    titleHint: "Squirrel Friends: RuPaul's Drag Race",
    isDefault: true,
  },
  {
    id: '85-south-show',
    feedUrl: 'https://feeds.megaphone.fm/TPC1168475191',
    topic: '#Podcasts',
    titleHint: 'The 85 South Show',
    isDefault: true,
  },
  {
    id: 'earn-your-leisure',
    feedUrl:
      'https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/8dbc4f54-a337-4481-9ef2-b355012b0a3d/eac4c628-29cb-469a-b5c8-b355012b0a48/podcast.rss',
    topic: '#TechTalks',
    titleHint: 'Earn Your Leisure',
    isDefault: true,
  },
];

let savedRefs: SavedPodcastChannelRef[] = [];
const channelCache = new Map<string, { item: PodcastChannelItem; fetchedAt: number }>();

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function persistRefs() {
  ensureDir();
  const tmp = `${CHANNELS_STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(savedRefs, null, 2), 'utf8');
  fs.renameSync(tmp, CHANNELS_STORE_FILE);
}

export function loadPodcastChannelRefs() {
  ensureDir();
  if (fs.existsSync(CHANNELS_STORE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(CHANNELS_STORE_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .filter(r => r && typeof r.id === 'string' && typeof r.feedUrl === 'string')
          .map(r => ({
            id: String(r.id).slice(0, 64),
            feedUrl: String(r.feedUrl).trim(),
            topic: ['#Podcasts', '#TechTalks', '#LiveMusic', '#Gaming'].includes(r.topic)
              ? r.topic
              : '#Podcasts',
            titleHint: typeof r.titleHint === 'string' ? r.titleHint.slice(0, 80) : undefined,
            isDefault: Boolean(r.isDefault),
          }));
        const nonLegacy = cleaned.filter(r => !LEGACY_DEFAULT_IDS.has(r.id));
        const customAdded = nonLegacy.filter(r => !r.isDefault);
        if (cleaned.every(r => LEGACY_DEFAULT_IDS.has(r.id))) {
          savedRefs = [...DEFAULT_REAL_PODCAST_FEEDS];
          persistRefs();
        } else if (cleaned.length !== nonLegacy.length) {
          savedRefs = [...DEFAULT_REAL_PODCAST_FEEDS, ...customAdded];
          persistRefs();
        } else {
          savedRefs = cleaned;
        }
        return;
      }
    } catch (err) {
      console.warn('Could not load podcast channel subscriptions:', err);
    }
  }
  savedRefs = [...DEFAULT_REAL_PODCAST_FEEDS];
  persistRefs();
}

export function parseDurationToSeconds(raw: string): number {
  const clean = raw.trim();
  if (!clean) return 0;
  if (/^\d+$/.test(clean)) return Math.max(0, Number(clean));
  const parts = clean.split(':').map(Number);
  if (parts.some(n => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.max(0, parts[0] * 60 + parts[1]);
  return 0;
}

export function stripHtmlTags(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchPublicUrlTextSafely(
  initialUrl: string,
  acceptHeader: string,
  maxBytes = MAX_FEED_BYTES
): Promise<{ body: string; finalUrl: string }> {
  let currentUrl = await validatePublicFetchUrl(initialUrl);
  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SuperstarBroadcastHub/1.0 (+Podcast-RSS)',
          Accept: acceptHeader,
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error('Feed redirect missing location header.');
        const nextUrl = new URL(loc, currentUrl);
        currentUrl = await validatePublicFetchUrl(nextUrl.toString());
        continue;
      }
      if (!res.ok) {
        throw new Error(`Feed server returned HTTP ${res.status}.`);
      }
      const reader = res.body?.getReader();
      if (!reader) {
        const text = await res.text();
        return { body: text.slice(0, maxBytes), finalUrl: currentUrl.toString() };
      }
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
      }
      return {
        body: Buffer.concat(chunks).toString('utf8'),
        finalUrl: currentUrl.toString(),
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects while fetching feed.');
}

function parseRssChannelXml(
  xml: string,
  ref: SavedPodcastChannelRef,
  finalUrl: string
): PodcastChannelItem {
  const $ = cheerio.load(xml, { xmlMode: true });
  const isAtom = $('channel > item').length === 0 && $('feed > entry').length > 0;

  const title =
    stripHtmlTags($('channel > title').first().text()).slice(0, 80) ||
    stripHtmlTags($('feed > title').first().text()).slice(0, 80) ||
    ref.titleHint ||
    'Podcast Channel';

  const author =
    stripHtmlTags($('channel > itunes\\:author').first().text()).slice(0, 60) ||
    stripHtmlTags($('channel > managingEditor').first().text()).slice(0, 60) ||
    stripHtmlTags($('feed > author > name').first().text()).slice(0, 60) ||
    title;

  const rawDesc =
    $('channel > itunes\\:summary').first().text() ||
    $('channel > description').first().text() ||
    $('feed > subtitle').first().text() ||
    '';
  const description = stripHtmlTags(rawDesc).slice(0, 260);

  const websiteUrl = sanitizeHttpUrl(
    $('channel > link').first().text().trim() ||
      $('feed > link[rel="alternate"]').attr('href') ||
      ''
  );

  const rawArtwork =
    $('channel > itunes\\:image').attr('href') ||
    $('channel > image > url').first().text().trim() ||
    $('feed > logo').first().text().trim() ||
    $('feed > icon').first().text().trim() ||
    '';
  const artworkUrl = sanitizeHttpUrl(rawArtwork) || '';

  const nodes = isAtom
    ? $('feed > entry').toArray().slice(0, MAX_EPISODES_PER_CHANNEL * 2)
    : $('channel > item').toArray().slice(0, MAX_EPISODES_PER_CHANNEL * 2);

  const episodes: PodcastChannelEpisode[] = [];
  for (const node of nodes) {
    if (episodes.length >= MAX_EPISODES_PER_CHANNEL) break;
    const el = $(node);
    const epTitle = stripHtmlTags(el.find('title').first().text()).slice(0, 140);
    const enclosureRaw = isAtom
      ? el.find('link[rel="enclosure"]').attr('href') ||
        el
          .find('link')
          .toArray()
          .map(lnk => $(lnk))
          .find(lnk => (lnk.attr('type') || '').startsWith('audio/'))
          ?.attr('href')
      : el.find('enclosure').attr('url');
    const audioUrl = sanitizeHttpUrl(enclosureRaw);
    if (!epTitle || !audioUrl) continue;

    const pubRaw = isAtom
      ? el.find('published').first().text().trim() || el.find('updated').first().text().trim()
      : el.find('pubDate').first().text().trim();
    const parsedDate = pubRaw ? new Date(pubRaw) : null;
    const publishedAt =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toISOString().split('T')[0]
        : '';

    const epDescRaw = isAtom
      ? el.find('summary').first().text() || el.find('content').first().text()
      : el.find('itunes\\:summary').first().text() || el.find('description').first().text() || '';
    const epCover = sanitizeHttpUrl(el.find('itunes\\:image').attr('href')) || artworkUrl;
    const durationRaw = el.find('itunes\\:duration').first().text().trim();
    const guidRaw = el.find('guid').first().text().trim() || el.find('id').first().text().trim() || audioUrl;
    const epHash = crypto.createHash('sha1').update(`${ref.id}:${guidRaw}`).digest('hex').slice(0, 12);

    episodes.push({
      id: `${ref.id}-${epHash}`,
      title: epTitle,
      audioUrl,
      publishedAt,
      durationSeconds: parseDurationToSeconds(durationRaw),
      summary: stripHtmlTags(epDescRaw).slice(0, 260),
      coverUrl: epCover,
    });
  }

  return {
    id: ref.id,
    title,
    author,
    description,
    feedUrl: finalUrl,
    websiteUrl,
    artworkUrl,
    topic: ref.topic,
    isDefault: ref.isDefault,
    lastFetchedAt: new Date().toISOString(),
    error: episodes.length === 0 ? 'Feed did not include any playable audio episodes.' : null,
    episodes,
  };
}

async function fetchChannelItem(
  ref: SavedPodcastChannelRef,
  forceRefresh = false
): Promise<PodcastChannelItem> {
  const cached = channelCache.get(ref.id);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < FEED_CACHE_TTL_MS) {
    return cached.item;
  }

  try {
    const { body, finalUrl } = await fetchPublicUrlTextSafely(
      ref.feedUrl,
      'application/rss+xml, application/xml, text/xml, */*'
    );
    const item = parseRssChannelXml(body, ref, finalUrl);
    channelCache.set(ref.id, { item, fetchedAt: Date.now() });
    return item;
  } catch (err: any) {
    const fallbackError =
      err?.name === 'AbortError'
        ? 'Feed timed out while loading.'
        : err?.message || 'Unable to load this podcast feed.';
    if (cached) {
      return { ...cached.item, error: fallbackError };
    }
    return {
      id: ref.id,
      title: ref.titleHint || 'Podcast Channel',
      author: '',
      description: '',
      feedUrl: ref.feedUrl,
      artworkUrl: '',
      topic: ref.topic,
      isDefault: ref.isDefault,
      lastFetchedAt: null,
      error: fallbackError,
      episodes: [],
    };
  }
}

export async function getPodcastChannels(forceRefresh = false): Promise<PodcastChannelItem[]> {
  if (savedRefs.length === 0) {
    loadPodcastChannelRefs();
  }
  const results = await Promise.allSettled(savedRefs.map(ref => fetchChannelItem(ref, forceRefresh)));
  return results
    .map((r, idx) =>
      r.status === 'fulfilled'
        ? r.value
        : {
            id: savedRefs[idx].id,
            title: savedRefs[idx].titleHint || 'Podcast Channel',
            author: '',
            description: '',
            feedUrl: savedRefs[idx].feedUrl,
            artworkUrl: '',
            topic: savedRefs[idx].topic,
            isDefault: savedRefs[idx].isDefault,
            lastFetchedAt: null,
            error: 'Could not reach podcast feed.',
            episodes: [],
          }
    );
}

export async function addPodcastChannel(params: {
  feedUrl: string;
  topic?: PodcastChannelItem['topic'];
}): Promise<PodcastChannelItem> {
  const cleanUrl = params.feedUrl.trim();
  if (!cleanUrl) {
    throw new Error('Podcast RSS feed URL is required.');
  }
  const normalizedExisting = savedRefs.find(r => r.feedUrl.toLowerCase() === cleanUrl.toLowerCase());
  if (normalizedExisting) {
    return fetchChannelItem(normalizedExisting, true);
  }

  const topic: PodcastChannelItem['topic'] =
    params.topic && ['#Podcasts', '#TechTalks', '#LiveMusic', '#Gaming'].includes(params.topic)
      ? params.topic
      : '#Podcasts';

  const { body, finalUrl } = await fetchPublicUrlTextSafely(
    cleanUrl,
    'application/rss+xml, application/xml, text/xml, */*'
  );

  const dupByFinal = savedRefs.find(r => r.feedUrl.toLowerCase() === finalUrl.toLowerCase());
  if (dupByFinal) {
    return fetchChannelItem(dupByFinal, true);
  }

  const idHash = crypto.createHash('sha1').update(finalUrl).digest('hex').slice(0, 8);
  const tempRef: SavedPodcastChannelRef = {
    id: `rss-${idHash}`,
    feedUrl: finalUrl,
    topic,
    isDefault: false,
  };
  const parsed = parseRssChannelXml(body, tempRef, finalUrl);
  if (parsed.episodes.length === 0) {
    throw new Error('No playable audio episodes were found in that RSS feed.');
  }

  const slugBase = parsed.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);
  const id = savedRefs.some(r => r.id === slugBase) ? `rss-${idHash}` : slugBase || `rss-${idHash}`;

  const saved: SavedPodcastChannelRef = {
    id,
    feedUrl: finalUrl,
    topic,
    titleHint: parsed.title,
    isDefault: false,
  };
  savedRefs.push(saved);
  persistRefs();

  const finalItem: PodcastChannelItem = { ...parsed, id };
  channelCache.set(id, { item: finalItem, fetchedAt: Date.now() });
  return finalItem;
}

export function removePodcastChannel(id: string): boolean {
  const idx = savedRefs.findIndex(r => r.id === id);
  if (idx < 0) return false;
  savedRefs.splice(idx, 1);
  channelCache.delete(id);
  persistRefs();
  return true;
}

export async function searchRealPodcasts(query: string): Promise<PodcastSearchResult[]> {
  const clean = query.trim().slice(0, 80);
  if (clean.length < 2) return [];

  const searchUrl = `https://itunes.apple.com/search?media=podcast&limit=10&term=${encodeURIComponent(
    clean
  )}`;
  const { body } = await fetchPublicUrlTextSafely(searchUrl, 'application/json', 1_000_000);
  const parsed = JSON.parse(body) as { results?: any[] };
  if (!Array.isArray(parsed.results)) return [];

  const items: PodcastSearchResult[] = [];
  for (const r of parsed.results) {
    const feedUrl = sanitizeHttpUrl(r?.feedUrl);
    if (!feedUrl) continue;
    items.push({
      collectionId: Number(r.collectionId) || 0,
      title: String(r.collectionName || r.trackName || 'Podcast').slice(0, 100),
      author: String(r.artistName || '').slice(0, 80),
      feedUrl,
      artworkUrl: sanitizeHttpUrl(r.artworkUrl600 || r.artworkUrl100) || '',
      genre: String(r.primaryGenreName || 'Podcast').slice(0, 40),
      trackCount: Math.max(0, Number(r.trackCount) || 0),
    });
  }
  return items;
}
