import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Library,
  Link2,
  Minimize2,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getYouTubeErrorMessage,
  getYouTubeWatchUrl,
  loadYouTubeIframeApi,
  MUSIC_COLLECTIONS,
  MusicTrack,
  parseYouTubeUrl,
  YouTubeParsedSource,
  YTNamespace,
  YTPlayerInstance,
} from '../utils/youtube';

export interface MusicPlayerPrefs {
  minimized: boolean;
  url: string;
  volume: number;
  muted: boolean;
  selectedArtist: 'talwinder' | 'nfak';
}

interface YouTubeMusicPlayerProps {
  prefs: MusicPlayerPrefs;
  onChangePrefs: (patch: Partial<MusicPlayerPrefs>) => void;
}

type PanelTab = 'library' | 'url';

function findTrackByVideoId(videoId: string): MusicTrack | undefined {
  for (const col of MUSIC_COLLECTIONS) {
    const match = col.tracks.find((t) => t.videoId === videoId);
    if (match) return match;
  }
  return undefined;
}

export const YouTubeMusicPlayer: React.FC<YouTubeMusicPlayerProps> = ({
  prefs,
  onChangePrefs,
}) => {
  const [tab, setTab] = useState<PanelTab>('library');
  const [urlInput, setUrlInput] = useState(prefs.url);
  const [loadedSource, setLoadedSource] = useState<YouTubeParsedSource | null>(() =>
    prefs.url ? parseYouTubeUrl(prefs.url) : null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isLoadingApi, setIsLoadingApi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorWatchUrl, setErrorWatchUrl] = useState<string | null>(null);
  const [trackTitle, setTrackTitle] = useState<string>(() => {
    const initial = prefs.url ? parseYouTubeUrl(prefs.url) : null;
    if (initial?.kind === 'video') {
      return findTrackByVideoId(initial.videoId)?.title ?? '';
    }
    return '';
  });
  const [trackArtist, setTrackArtist] = useState<string>(() => {
    const initial = prefs.url ? parseYouTubeUrl(prefs.url) : null;
    if (initial?.kind === 'video') {
      return findTrackByVideoId(initial.videoId)?.artist ?? '';
    }
    return '';
  });

  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const ytRef = useRef<YTNamespace | null>(null);
  const initializingRef = useRef<Promise<YTPlayerInstance | null> | null>(null);
  const pendingLoadRef = useRef<{ source: YouTubeParsedSource; shouldPlay: boolean } | null>(null);
  const loadedSourceRef = useRef<YouTubeParsedSource | null>(loadedSource);
  const volumeRef = useRef(prefs.volume);
  const mutedRef = useRef(prefs.muted);

  useEffect(() => {
    loadedSourceRef.current = loadedSource;
  }, [loadedSource]);

  useEffect(() => {
    volumeRef.current = prefs.volume;
    mutedRef.current = prefs.muted;
  }, [prefs.volume, prefs.muted]);

  const applySourceToPlayer = useCallback(
    (player: YTPlayerInstance, source: YouTubeParsedSource, shouldPlay: boolean) => {
      setErrorMsg(null);
      setErrorWatchUrl(null);
      if (source.kind === 'playlist' || source.playlistId) {
        const opts = {
          list: source.playlistId!,
          listType: 'playlist' as const,
          index: 0,
          startSeconds: 0,
        };
        if (shouldPlay) {
          player.loadPlaylist(opts);
        } else {
          player.cuePlaylist(opts);
        }
      } else {
        if (shouldPlay) {
          player.loadVideoById({ videoId: source.videoId, startSeconds: 0 });
        } else {
          player.cueVideoById({ videoId: source.videoId, startSeconds: 0 });
        }
      }
    },
    []
  );

  const ensurePlayerInitialized = useCallback(async (): Promise<YTPlayerInstance | null> => {
    // Guarantee strictly ONE YouTube player instance (no duplicate players or audio)
    if (playerRef.current) return playerRef.current;
    if (initializingRef.current) return initializingRef.current;
    if (!hostRef.current) return null;

    setIsLoadingApi(true);
    setErrorMsg(null);
    setErrorWatchUrl(null);

    const promise = (async () => {
      try {
        const YT = await loadYouTubeIframeApi();
        ytRef.current = YT;
        if (!hostRef.current) {
          setIsLoadingApi(false);
          return null;
        }

        hostRef.current.innerHTML = '';
        const mountEl = document.createElement('div');
        hostRef.current.appendChild(mountEl);

        return await new Promise<YTPlayerInstance>((resolve) => {
          const player = new YT.Player(mountEl, {
            width: '100%',
            height: '100%',
            playerVars: {
              autoplay: 0,
              controls: 1,
              playsinline: 1,
              rel: 0,
              modestbranding: 1,
              enablejsapi: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: (ev) => {
                playerRef.current = ev.target;
                ev.target.setVolume(volumeRef.current);
                if (mutedRef.current) {
                  ev.target.mute();
                } else {
                  ev.target.unMute();
                }
                setIsReady(true);
                setIsLoadingApi(false);

                const pending = pendingLoadRef.current;
                pendingLoadRef.current = null;
                if (pending) {
                  applySourceToPlayer(ev.target, pending.source, pending.shouldPlay);
                }
                resolve(ev.target);
              },
              onStateChange: (ev) => {
                const YTState = ytRef.current?.PlayerState;
                if (!YTState) return;
                if (ev.data === YTState.PLAYING) {
                  setIsPlaying(true);
                  setErrorMsg(null);
                  setErrorWatchUrl(null);
                  const videoData = ev.target.getVideoData?.();
                  const matched = videoData?.video_id
                    ? findTrackByVideoId(videoData.video_id)
                    : undefined;
                  if (matched) {
                    setTrackTitle(matched.title);
                    setTrackArtist(matched.artist);
                  } else if (videoData?.title) {
                    setTrackTitle(videoData.title);
                  }
                } else if (
                  ev.data === YTState.PAUSED ||
                  ev.data === YTState.ENDED ||
                  ev.data === YTState.CUED ||
                  ev.data === YTState.UNSTARTED
                ) {
                  setIsPlaying(false);
                  if (ev.data === YTState.CUED) {
                    const videoData = ev.target.getVideoData?.();
                    const matched = videoData?.video_id
                      ? findTrackByVideoId(videoData.video_id)
                      : undefined;
                    if (matched) {
                      setTrackTitle(matched.title);
                      setTrackArtist(matched.artist);
                    } else if (videoData?.title) {
                      setTrackTitle(videoData.title);
                    }
                  }
                }
              },
              onError: (ev) => {
                setIsPlaying(false);
                setErrorMsg(getYouTubeErrorMessage(ev.data));
                setErrorWatchUrl(getYouTubeWatchUrl(loadedSourceRef.current));
              },
            },
          });
          playerRef.current = player;
        });
      } catch {
        setIsLoadingApi(false);
        setErrorMsg('Could not connect to YouTube Player.');
        return null;
      } finally {
        initializingRef.current = null;
      }
    })();

    initializingRef.current = promise;
    return promise;
  }, [applySourceToPlayer]);

  // Clean up only when the entire app unmounts
  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, []);

  const handlePlayTrack = async (track: MusicTrack) => {
    const source: YouTubeParsedSource = { kind: 'video', videoId: track.videoId };
    const watchUrl = `https://www.youtube.com/watch?v=${track.videoId}`;
    setLoadedSource(source);
    loadedSourceRef.current = source;
    setUrlInput(watchUrl);
    setTrackTitle(track.title);
    setTrackArtist(track.artist);
    setErrorMsg(null);
    setErrorWatchUrl(null);
    onChangePrefs({ url: watchUrl, selectedArtist: track.artist === 'Talwinder' ? 'talwinder' : 'nfak' });

    if (playerRef.current && isReady) {
      applySourceToPlayer(playerRef.current, source, true);
    } else {
      pendingLoadRef.current = { source, shouldPlay: true };
      await ensurePlayerInitialized();
    }
  };

  const handleLoadUrl = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsed = parseYouTubeUrl(urlInput);
    if (!parsed) {
      setErrorMsg('Invalid YouTube URL. Paste a standard video, Short, or playlist link.');
      setErrorWatchUrl(null);
      return;
    }

    setErrorMsg(null);
    setErrorWatchUrl(null);
    const matched = parsed.kind === 'video' ? findTrackByVideoId(parsed.videoId) : undefined;
    setTrackTitle(matched?.title ?? 'YouTube Track');
    setTrackArtist(matched?.artist ?? '');
    setLoadedSource(parsed);
    loadedSourceRef.current = parsed;
    onChangePrefs({ url: urlInput.trim() });

    if (playerRef.current && isReady) {
      applySourceToPlayer(playerRef.current, parsed, true);
    } else {
      pendingLoadRef.current = { source: parsed, shouldPlay: true };
      await ensurePlayerInitialized();
    }
  };

  const handleTogglePlay = async () => {
    if (!loadedSource) {
      const firstTrack = MUSIC_COLLECTIONS[0].tracks[0];
      await handlePlayTrack(firstTrack);
      return;
    }

    if (!playerRef.current || !isReady) {
      pendingLoadRef.current = { source: loadedSource, shouldPlay: true };
      await ensurePlayerInitialized();
      return;
    }

    try {
      if (isPlaying) {
        playerRef.current.pauseVideo();
      } else {
        playerRef.current.playVideo();
      }
    } catch {
      setErrorMsg('Tap Play inside the video box to start playback.');
    }
  };

  const handleStop = () => {
    if (playerRef.current && isReady) {
      try {
        playerRef.current.stopVideo();
      } catch {
        // ignore
      }
    }
    setIsPlaying(false);
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
    const nextMuted = clamped === 0;
    onChangePrefs({ volume: clamped, muted: nextMuted });
    if (playerRef.current && isReady) {
      try {
        playerRef.current.setVolume(clamped);
        if (nextMuted) {
          playerRef.current.mute();
        } else {
          playerRef.current.unMute();
        }
      } catch {
        // ignore
      }
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !prefs.muted;
    onChangePrefs({ muted: nextMuted });
    if (playerRef.current && isReady) {
      try {
        if (nextMuted) {
          playerRef.current.mute();
        } else {
          playerRef.current.unMute();
          if (prefs.volume === 0) {
            onChangePrefs({ muted: false, volume: 50 });
            playerRef.current.setVolume(50);
          }
        }
      } catch {
        // ignore
      }
    }
  };

  const activeCollection =
    MUSIC_COLLECTIONS.find((c) => c.id === prefs.selectedArtist) ?? MUSIC_COLLECTIONS[0];
  const isPlaylist =
    loadedSource?.kind === 'playlist' || Boolean(loadedSource?.playlistId);
  const currentVideoId = loadedSource?.kind === 'video' ? loadedSource.videoId : null;

  return (
    <>
      {/* === MINIMIZED: ONLY a tiny floating Music Icon (no title, no box, no controls) === */}
      {prefs.minimized && (
        <button
          type="button"
          onClick={() => onChangePrefs({ minimized: false })}
          aria-label={isPlaying ? 'Music playing — open player' : 'Open music player'}
          title={isPlaying ? 'Music playing (click to open)' : 'Music'}
          className={`fixed top-[56px] right-2.5 z-30 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 transition-transform active:scale-95 sm:top-[68px] sm:right-4 ${
            isPlaying
              ? 'anim-music-glow border-[#5eead4] bg-[#0f766e] text-[#fff8ee]'
              : 'border-[#2b1f1a]/65 bg-[#fff7ea]/90 text-[#2b1f1a] hover:bg-[#fef3c7]'
          }`}
        >
          <Music className="h-4 w-4" />
        </button>
      )}

      {/* === EXPANDED: Compact floating panel (iframe stays mounted when minimized for background playback) === */}
      <aside
        aria-label="Music Player"
        className={
          prefs.minimized
            ? 'pointer-events-none fixed top-0 left-0 h-0 w-0 overflow-hidden opacity-0'
            : 'fixed top-[56px] right-2.5 left-2.5 z-30 mx-auto max-w-[300px] sm:top-[68px] sm:right-4 sm:left-auto sm:mx-0 sm:w-[292px]'
        }
        aria-hidden={prefs.minimized}
      >
        <div className="board-card overflow-hidden rounded-2xl bg-[#fff7ea] text-[#2b1f1a] shadow-[0_8px_24px_rgba(43,31,26,0.32)]">
          {/* Compact Top Bar: Current Song Title + Minimize */}
          <div className="flex items-center justify-between gap-2 border-b border-[#2b1f1a]/15 bg-[#f4e2c2] px-2.5 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                  isPlaying
                    ? 'anim-music-glow border-[#5eead4] bg-[#0f766e] text-[#fff8ee]'
                    : 'border-[#2b1f1a]/25 bg-[#fffdf7] text-[#2b1f1a]'
                }`}
              >
                <Music className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="truncate font-display text-[11.5px] font-bold text-[#2b1f1a]">
                  {trackTitle || 'Music Player'}
                </div>
                {trackArtist && (
                  <div className="truncate text-[9.5px] font-semibold text-[#6b4f3f]">
                    {trackArtist}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onChangePrefs({ minimized: true })}
              aria-label="Minimize music player"
              title="Minimize"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#2b1f1a]/20 bg-[#fffdf7] text-[#2b1f1a] hover:bg-[#fef3c7]"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2 p-2">
            {/* Compact Official YouTube IFrame Embed */}
            <div className="relative h-[138px] w-full overflow-hidden rounded-xl border border-[#2b1f1a]/25 bg-[#1c1917]">
              <div ref={hostRef} className="h-full w-full" />
              {!loadedSource && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center text-[#f5efe6]/80">
                  <Music className="h-5 w-5 opacity-70" />
                  <span className="text-[10.5px] font-semibold">
                    Select a song below or paste a YouTube link
                  </span>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#991b1b]/25 bg-[#fee2e2]/85 px-2 py-1 text-[10px] font-semibold text-[#7f1d1d]">
                <span className="leading-snug">{errorMsg}</span>
                {errorWatchUrl && (
                  <a
                    href={errorWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#991b1b] px-1.5 py-0.5 text-[9.5px] font-bold text-white"
                  >
                    <span>YouTube</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
            )}

            {/* Compact Transport & Volume Controls */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                {isPlaylist && (
                  <button
                    type="button"
                    onClick={() => playerRef.current?.previousVideo()}
                    disabled={!isReady}
                    aria-label="Previous"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#2b1f1a]/25 bg-[#fffdf7] text-[#2b1f1a] disabled:opacity-40"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleTogglePlay()}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  title={isPlaying ? 'Pause' : 'Play'}
                  className="game-btn flex h-7 items-center gap-1 rounded-lg bg-[#0f766e] px-2 text-[10.5px] font-bold text-[#fff8ee]"
                >
                  {isPlaying ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="h-3 w-3 fill-current" />
                  )}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="Stop"
                  title="Stop"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#2b1f1a]/25 bg-[#fffdf7] text-[#7f1d1d] hover:bg-[#fee2e2]"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
                {isPlaylist && (
                  <button
                    type="button"
                    onClick={() => playerRef.current?.nextVideo()}
                    disabled={!isReady}
                    aria-label="Next"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#2b1f1a]/25 bg-[#fffdf7] text-[#2b1f1a] disabled:opacity-40"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={prefs.muted ? 'Unmute' : 'Mute'}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#2b1f1a]/20 bg-[#fffdf7] text-[#2b1f1a]"
                >
                  {prefs.muted || prefs.volume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#991b1b]" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={prefs.muted ? 0 : prefs.volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="h-1.5 w-16 cursor-pointer accent-[#0f766e]"
                />
              </div>
            </div>

            {/* Compact Mode Tabs: Artist Library | Paste YouTube URL */}
            <div className="flex gap-1 border-t border-[#2b1f1a]/12 pt-1.5">
              <button
                type="button"
                onClick={() => setTab('library')}
                className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold ${
                  tab === 'library'
                    ? 'bg-[#2b1f1a] text-[#fff8ee]'
                    : 'bg-[#f4e2c2]/70 text-[#4a3529]'
                }`}
              >
                <Library className="h-3 w-3" />
                <span>Library</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('url')}
                className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold ${
                  tab === 'url'
                    ? 'bg-[#2b1f1a] text-[#fff8ee]'
                    : 'bg-[#f4e2c2]/70 text-[#4a3529]'
                }`}
              >
                <Link2 className="h-3 w-3" />
                <span>Paste URL</span>
              </button>
            </div>

            {tab === 'library' ? (
              <div className="space-y-1.5">
                {/* Artist Collection Selector */}
                <div className="flex gap-1">
                  {MUSIC_COLLECTIONS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => onChangePrefs({ selectedArtist: col.id })}
                      className={`flex-1 truncate rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                        prefs.selectedArtist === col.id
                          ? 'border-[#0f766e] bg-[#ccfbf1] text-[#0f766e]'
                          : 'border-[#2b1f1a]/15 bg-[#fffdf7] text-[#5c4334]'
                      }`}
                    >
                      {col.name}
                    </button>
                  ))}
                </div>

                {/* Compact Scrollable Track List with Real Thumbnails */}
                <div className="market-scroll max-h-[126px] space-y-1 overflow-y-auto pr-0.5">
                  {activeCollection.tracks.map((track) => {
                    const active = currentVideoId === track.videoId;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => void handlePlayTrack(track)}
                        className={`flex w-full items-center gap-1.5 rounded-lg border p-1 text-left transition ${
                          active
                            ? 'border-[#0f766e] bg-[#e6f7f4]'
                            : 'border-[#2b1f1a]/12 bg-[#fffdf8] hover:bg-[#fef3c7]/60'
                        }`}
                      >
                        <img
                          src={track.thumbnail}
                          alt={track.title}
                          loading="lazy"
                          className="h-7 w-12 shrink-0 rounded object-cover"
                        />
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="truncate text-[10.5px] font-bold text-[#2b1f1a]">
                            {track.title}
                          </div>
                          <div className="truncate text-[9px] text-[#6b4f3f]">
                            {track.channel}
                          </div>
                        </div>
                        <span className="shrink-0 pr-0.5 text-[#0f766e]">
                          {active && isPlaying ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5 fill-current" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleLoadUrl(e)} className="flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (errorMsg) {
                      setErrorMsg(null);
                      setErrorWatchUrl(null);
                    }
                  }}
                  placeholder="Paste YouTube video or Short URL"
                  aria-label="Paste YouTube URL"
                  className="min-h-[32px] min-w-0 flex-1 rounded-lg border border-[#2b1f1a]/30 bg-[#fffdf8] px-2 text-[10.5px] text-[#2b1f1a] placeholder:text-[#8b7362] focus:border-[#0f766e] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isLoadingApi}
                  className="game-btn min-h-[32px] shrink-0 rounded-lg bg-[#0f766e] px-2.5 text-[10.5px] font-bold text-[#fff8ee] disabled:opacity-60"
                >
                  {isLoadingApi ? '...' : 'Play'}
                </button>
              </form>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
