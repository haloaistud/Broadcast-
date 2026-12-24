import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { formatDuration, getInitials, isSafeHttpUrl } from '../src/utils/format';
import {
  isAllowedOrigin,
  parseCookieHeader,
  resolveConfinedMediaPath,
  sanitizeHttpUrl,
} from '../server/security';
import { DEFAULT_REAL_PODCAST_FEEDS } from '../server/podcastChannels';
import { createChannelRecord, serializeChannel } from '../server/store';

describe('Formatting & Security Helpers', () => {
  it('formats durations cleanly across seconds, minutes, and hours', () => {
    assert.equal(formatDuration(0), '00:00');
    assert.equal(formatDuration(65), '01:05');
    assert.equal(formatDuration(3661), '1:01:01');
  });

  it('extracts initials safely for single and multi-word names', () => {
    assert.equal(getInitials('Host Companion'), 'HC');
    assert.equal(getInitials('Nova'), 'NO');
  });

  it('validates safe HTTP(S) URLs and rejects javascript: URLs', () => {
    assert.equal(isSafeHttpUrl('https://example.com/feed.xml'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(sanitizeHttpUrl('javascript:alert(1)'), undefined);
    assert.equal(sanitizeHttpUrl('@superstar', 'twitter'), 'https://x.com/superstar');
  });

  it('parses cookie headers and allows localhost origins', () => {
    const cookies = parseCookieHeader('sbh_session=abc123; theme=dark');
    assert.equal(cookies.sbh_session, 'abc123');
    assert.equal(cookies.theme, 'dark');
    assert.equal(isAllowedOrigin('http://localhost:3000'), true);
  });

  it('blocks path traversal outside media directory', () => {
    const mediaDir = path.join('/tmp', 'sbh-media-root');
    assert.equal(resolveConfinedMediaPath(mediaDir, '../../etc/passwd'), null);
    assert.equal(
      resolveConfinedMediaPath(mediaDir, 'clip-1.mp4'),
      path.join(path.resolve(mediaDir), 'clip-1.mp4')
    );
  });

  it('ships verified HTTPS RSS feeds for popular urban podcast channels', () => {
    const ids = DEFAULT_REAL_PODCAST_FEEDS.map(f => f.id);
    for (const expected of [
      'the-breakfast-club',
      'club-shay-shay',
      'drink-champs',
      'rupaul-squirrel-friends',
      '85-south-show',
      'earn-your-leisure',
    ]) {
      assert.ok(ids.includes(expected), `Missing default podcast feed: ${expected}`);
    }
    for (const feed of DEFAULT_REAL_PODCAST_FEEDS) {
      assert.equal(isSafeHttpUrl(feed.feedUrl), true);
      assert.ok(feed.feedUrl.startsWith('https://'));
    }
  });

  it('serializes cuedAudio broadcast state cleanly on channels', () => {
    const ch = createChannelRecord('test-main', 'Main Channel', 'General', '', 'main', null);
    assert.equal(serializeChannel(ch).cuedAudio, null);

    ch.cuedAudio = {
      id: 'ep-1',
      title: 'Live Culture Hour',
      showName: 'The Breakfast Club',
      host: 'Breakfast Club',
      audioUrl: 'https://example.com/episode.mp3',
      durationSeconds: 3600,
      topic: '#Podcasts',
      cuedBy: 'Host',
      cuedAt: new Date().toISOString(),
    };
    const serialized = serializeChannel(ch);
    assert.equal(serialized.cuedAudio?.showName, 'The Breakfast Club');
    assert.equal(serialized.cuedAudio?.audioUrl, 'https://example.com/episode.mp3');
  });
});
