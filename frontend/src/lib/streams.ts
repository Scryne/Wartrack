export interface StreamChannel {
  id: string;
  name: string;
  embedUrl: string;
  externalUrl: string;
}

// youtube-nocookie.com: YouTube's privacy-enhanced embed host. Same player,
// no tracking cookies set by merely opening the dashboard.
const EMBED_HOST = 'https://www.youtube-nocookie.com/embed';
const EMBED_PARAMS = 'autoplay=1&mute=1&rel=0&modestbranding=1';

/**
 * A 24/7 broadcast gets a new video ID whenever the channel restarts it, so a
 * hard-coded ID eventually shows "video unavailable" (four of eight had done so
 * by 2026-09). Where YouTube serves it, the channel form
 * (embed/live_stream?channel=) follows the current broadcast by itself; the
 * others pin today's ID. externalUrl always points at the channel's /live page,
 * which never goes stale, so "YouTube'da aç" still works after an embed ID has
 * rotted.
 */
const byChannel = (channelId: string) => `${EMBED_HOST}/live_stream?channel=${channelId}&${EMBED_PARAMS}`;
const byVideo = (videoId: string) => `${EMBED_HOST}/${videoId}?${EMBED_PARAMS}`;
const livePage = (handle: string) => `https://www.youtube.com/@${handle}/live`;

export const PRESET_CHANNELS: StreamChannel[] = [
  { id: 'aljazeera-en', name: 'Al Jazeera EN', embedUrl: byChannel('UCNye-wNBqNL5ZzHSJj3l8Bg'), externalUrl: livePage('aljazeeraenglish') },
  { id: 'aljazeera-ar', name: 'Al Jazeera AR', embedUrl: byVideo('N8xxOD0nT1Y'), externalUrl: livePage('aljazeera') },
  { id: 'france24-en', name: 'France 24 EN', embedUrl: byVideo('HvZt-nh9sGg'), externalUrl: livePage('France24_en') },
  { id: 'france24-fr', name: 'France 24 FR', embedUrl: byVideo('a47ckXKZjxI'), externalUrl: livePage('FRANCE24') },
  { id: 'skynews', name: 'Sky News', embedUrl: byVideo('SPtvJn-RRZE'), externalUrl: livePage('SkyNews') },
  { id: 'dw-en', name: 'DW News EN', embedUrl: byChannel('UCknLrEdhRCp1aegoMqRaCZg'), externalUrl: livePage('dwnews') },
  { id: 'bloomberg', name: 'Bloomberg TV', embedUrl: byVideo('QB5BNdBFujE'), externalUrl: livePage('markets') },
  // Third-party OSINT channel re-streaming public city cameras in the region.
  { id: 'intel-cams', name: 'Bölge kameraları', embedUrl: byVideo('5WPpZzGcFnI'), externalUrl: livePage('intelcamslive') }
];

const VIDEO_ID = /^[\w-]{11}$/;
const CHANNEL_ID = /^UC[\w-]{22}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com']);

/**
 * A YouTube link or video ID as a playable stream, or null when it is neither.
 * Anything else used to be framed as it came, or silently replaced with Al
 * Jazeera under the name "Özel yayın".
 */
export function parseCustomStream(input: string): StreamChannel | null {
  const text = input.trim();
  const custom = (embedUrl: string, externalUrl: string): StreamChannel => ({ id: 'custom', name: 'Özel yayın', embedUrl, externalUrl });
  const video = (id: string) => custom(byVideo(id), `https://www.youtube.com/watch?v=${id}`);
  if (VIDEO_ID.test(text)) return video(text);

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }

  const [first, second] = url.pathname.split('/').filter(Boolean);
  if (url.hostname === 'youtu.be') return first && VIDEO_ID.test(first) ? video(first) : null;
  if (!YOUTUBE_HOSTS.has(url.hostname)) return null;

  const id = url.searchParams.get('v') ?? (['live', 'embed', 'shorts', 'v'].includes(first) ? second : undefined);
  if (id && VIDEO_ID.test(id)) return video(id);
  const channel = first === 'channel' ? second : url.searchParams.get('channel');
  if (channel && CHANNEL_ID.test(channel)) return custom(byChannel(channel), `https://www.youtube.com/channel/${channel}/live`);
  return null;
}
