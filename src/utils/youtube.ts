export type YouTubeParsedSource =
  | { kind: 'video'; videoId: string; playlistId?: string }
  | { kind: 'playlist'; playlistId: string };

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;

/**
 * Parses standard YouTube / YouTube Music video and playlist URLs.
 * Returns null if the input is not a valid embeddable YouTube URL or video ID.
 */
export function parseYouTubeUrl(rawInput: string): YouTubeParsedSource | null {
  const input = rawInput.trim();
  if (!input) return null;

  // Allow pasting a raw 11-character video ID directly
  if (VIDEO_ID_RE.test(input)) {
    return { kind: 'video', videoId: input };
  }

  let parsedUrl: URL;
  try {
    const withProtocol = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    parsedUrl = new URL(withProtocol);
  } catch {
    return null;
  }

  const host = parsedUrl.hostname.replace(/^www\./i, '').toLowerCase();
  const isYouTubeHost =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'youtu.be';

  if (!isYouTubeHost) return null;

  const listParam = parsedUrl.searchParams.get('list')?.trim() ?? '';
  const validList = PLAYLIST_ID_RE.test(listParam) ? listParam : undefined;

  if (host === 'youtu.be') {
    const seg = parsedUrl.pathname.split('/').filter(Boolean)[0] ?? '';
    if (VIDEO_ID_RE.test(seg)) {
      return validList
        ? { kind: 'video', videoId: seg, playlistId: validList }
        : { kind: 'video', videoId: seg };
    }
    return null;
  }

  const path = parsedUrl.pathname;
  const parts = path.split('/').filter(Boolean);

  // Explicit playlist page: /playlist?list=...
  if (parts[0] === 'playlist' && validList) {
    return { kind: 'playlist', playlistId: validList };
  }

  // Standard watch URL: /watch?v=...(&list=...)
  const vParam = parsedUrl.searchParams.get('v')?.trim() ?? '';
  if (VIDEO_ID_RE.test(vParam)) {
    return validList
      ? { kind: 'video', videoId: vParam, playlistId: validList }
      : { kind: 'video', videoId: vParam };
  }

  // /embed/ID, /shorts/ID, /live/ID, /v/ID
  if (
    parts.length >= 2 &&
    (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
  ) {
    if (parts[1] === 'videoseries' && validList) {
      return { kind: 'playlist', playlistId: validList };
    }
    if (VIDEO_ID_RE.test(parts[1])) {
      return validList
        ? { kind: 'video', videoId: parts[1], playlistId: validList }
        : { kind: 'video', videoId: parts[1] };
    }
  }

  // Fallback if only a valid playlist ID is present on a YouTube host
  if (validList) {
    return { kind: 'playlist', playlistId: validList };
  }

  return null;
}

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  nextVideo: () => void;
  previousVideo: () => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  cueVideoById: (options: { videoId: string; startSeconds?: number } | string) => void;
  loadVideoById: (options: { videoId: string; startSeconds?: number } | string) => void;
  cuePlaylist: (options: {
    list: string;
    listType: 'playlist';
    index?: number;
    startSeconds?: number;
  }) => void;
  loadPlaylist: (options: {
    list: string;
    listType: 'playlist';
    index?: number;
    startSeconds?: number;
  }) => void;
  getVideoData?: () => { title?: string; video_id?: string };
  destroy: () => void;
}

export interface YTPlayerEvent {
  target: YTPlayerInstance;
  data: number;
}

export interface YTPlayerOptions {
  height?: string | number;
  width?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: YTPlayerEvent) => void;
    onStateChange?: (event: YTPlayerEvent) => void;
    onError?: (event: YTPlayerEvent) => void;
  };
}

export interface YTNamespace {
  Player: new (element: HTMLElement | string, options: YTPlayerOptions) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;

/**
 * Loads the official YouTube IFrame Player API exactly once per page session.
 */
export function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube API requires a browser environment.'));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    const prevCallback = window.onYouTubeIframeAPIReady;
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        apiLoadPromise = null;
        reject(new Error('YouTube API load timed out.'));
      }
    }, 15000);

    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCallback === 'function') {
        prevCallback();
      }
      if (!settled && window.YT && window.YT.Player) {
        settled = true;
        window.clearTimeout(timeoutId);
        resolve(window.YT);
      }
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeoutId);
          apiLoadPromise = null;
          reject(new Error('Failed to load YouTube IFrame API.'));
        }
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

export interface MusicTrack {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  channel: string;
  thumbnail: string;
}

export interface ArtistCollection {
  id: 'talwinder' | 'nfak';
  name: string;
  tracks: MusicTrack[];
}

/**
 * All entries verified live via YouTube's official oEmbed API.
 */
export const MUSIC_COLLECTIONS: ArtistCollection[] = [
  {
    id: 'talwinder',
    name: 'Talwinder',
    tracks: [
      {
        id: 'tw-khayaal',
        videoId: 'JFUoE0ArWd4',
        title: 'Khayaal',
        artist: 'Talwinder',
        channel: 'Sony Music India',
        thumbnail: 'https://i.ytimg.com/vi/JFUoE0ArWd4/mqdefault.jpg',
      },
      {
        id: 'tw-dhundhala',
        videoId: 'Xy1Pzu1yZGg',
        title: 'Dhundhala',
        artist: 'Talwinder',
        channel: 'Yashraj',
        thumbnail: 'https://i.ytimg.com/vi/Xy1Pzu1yZGg/mqdefault.jpg',
      },
      {
        id: 'tw-haseen',
        videoId: 'IltsOcCj1Ak',
        title: 'Haseen',
        artist: 'Talwinder',
        channel: 'Talwiinder',
        thumbnail: 'https://i.ytimg.com/vi/IltsOcCj1Ak/mqdefault.jpg',
      },
      {
        id: 'tw-kaatilana',
        videoId: '3E012y-FEV4',
        title: 'Kaatilana',
        artist: 'Talwinder',
        channel: 'Talwiinder',
        thumbnail: 'https://i.ytimg.com/vi/3E012y-FEV4/mqdefault.jpg',
      },
      {
        id: 'tw-assay',
        videoId: 'G9BEPYH9vqs',
        title: 'Assay Passay',
        artist: 'Talwinder',
        channel: 'Talwiinder',
        thumbnail: 'https://i.ytimg.com/vi/G9BEPYH9vqs/mqdefault.jpg',
      },
      {
        id: 'tw-jukebox',
        videoId: 'Z2ITRrucYic',
        title: 'Talwiinder X Halloween Jukebox',
        artist: 'Talwinder',
        channel: 'Sony Music India',
        thumbnail: 'https://i.ytimg.com/vi/Z2ITRrucYic/mqdefault.jpg',
      },
    ],
  },
  {
    id: 'nfak',
    name: 'Nusrat Fateh Ali Khan',
    tracks: [
      {
        id: 'nfak-halka',
        videoId: 'UIPXHsUXVH0',
        title: 'Ye Jo Halka Halka Saroor Hai',
        artist: 'Nusrat Fateh Ali Khan',
        channel: 'Oriental Star Agencies',
        thumbnail: 'https://i.ytimg.com/vi/UIPXHsUXVH0/mqdefault.jpg',
      },
      {
        id: 'nfak-sanson',
        videoId: 'FSyJGsS3fqM',
        title: 'Sanson Ki Mala Pe Simroon Main',
        artist: 'Nusrat Fateh Ali Khan',
        channel: 'Oriental Star Agencies',
        thumbnail: 'https://i.ytimg.com/vi/FSyJGsS3fqM/mqdefault.jpg',
      },
      {
        id: 'nfak-afreen',
        videoId: '2F7G9bOIwlk',
        title: 'Afreen Afreen',
        artist: 'Nusrat Fateh Ali Khan',
        channel: 'Saregama Music',
        thumbnail: 'https://i.ytimg.com/vi/2F7G9bOIwlk/mqdefault.jpg',
      },
      {
        id: 'nfak-kali',
        videoId: 'lsqsggtTZfs',
        title: 'Kali Kali Zulfon Ke Phande Na',
        artist: 'Nusrat Fateh Ali Khan',
        channel: 'Oriental Star Agencies',
        thumbnail: 'https://i.ytimg.com/vi/lsqsggtTZfs/mqdefault.jpg',
      },
      {
        id: 'nfak-dillagi',
        videoId: 'q4NVp-aFZSw',
        title: 'Tumhein Dillagi Bhool Jani Paray Gi',
        artist: 'Nusrat Fateh Ali Khan',
        channel: 'Live Qawwali',
        thumbnail: 'https://i.ytimg.com/vi/q4NVp-aFZSw/mqdefault.jpg',
      },
      {
        id: 'nfak-jukebox',
        videoId: '7riELQ_Hd14',
        title: 'Best Qawwalies Jukebox',
        artist: 'Nusrat Fateh Ali Khan',
        channel: 'Oriental Star Agencies',
        thumbnail: 'https://i.ytimg.com/vi/7riELQ_Hd14/mqdefault.jpg',
      },
    ],
  },
];

export function getYouTubeWatchUrl(source: YouTubeParsedSource | null): string | null {
  if (!source) return null;
  if (source.kind === 'playlist') {
    return `https://www.youtube.com/playlist?list=${encodeURIComponent(source.playlistId)}`;
  }
  if (source.playlistId) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(source.videoId)}&list=${encodeURIComponent(source.playlistId)}`;
  }
  return `https://www.youtube.com/watch?v=${encodeURIComponent(source.videoId)}`;
}

export function getYouTubeErrorMessage(code: number): string {
  switch (code) {
    case 2:
      return 'Invalid YouTube link or video ID.';
    case 5:
      return 'Browser could not play this video.';
    case 100:
      return 'Video or playlist is unavailable or restricted.';
    case 101:
    case 150:
      return 'Embedding is disabled for this video by the owner.';
    default:
      return 'Unable to play this YouTube link.';
  }
}
