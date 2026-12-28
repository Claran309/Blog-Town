import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { PostMediaItem } from '../scene/brick-town/types';
import type { DiaryAudio, DiaryVideo } from '../data/town-diary';

type MediaPauseListener = (activeId: string) => void;
const mediaListeners = new Set<MediaPauseListener>();

export function notifyMediaPlay(activeId: string) {
  for (const listener of mediaListeners) listener(activeId);
}

function subscribeMediaPlay(listener: MediaPauseListener) {
  mediaListeners.add(listener);
  return () => {
    mediaListeners.delete(listener);
  };
}

const BVID_RE = /^BV[0-9A-Za-z]{10,}$/;

export function extractBvid(input?: string): string | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (BVID_RE.test(trimmed)) return trimmed;
  const match = trimmed.match(/\b(BV[0-9A-Za-z]{10,})\b/);
  return match?.[1];
}

function formatSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export type VideoPreviewProps = {
  src: string;
  provider?: 'native' | 'bilibili';
  bvid?: string;
  poster?: string;
  title?: string;
  duration?: string;
  compact?: boolean;
};

export function VideoPreviewCard({
  src,
  provider,
  bvid,
  poster,
  title,
  duration,
  compact = false,
}: VideoPreviewProps) {
  const playerId = useId();
  const [loaded, setLoaded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const resolvedBvid = provider === 'bilibili' ? (extractBvid(bvid) ?? extractBvid(src)) : extractBvid(bvid);
  const isBilibili = Boolean(resolvedBvid);
  const bilibiliOriginHref = resolvedBvid ? `https://www.bilibili.com/video/${encodeURIComponent(resolvedBvid)}` : undefined;
  const invalidBilibili = provider === 'bilibili' && !resolvedBvid;
  const label = title || (isBilibili ? `哔哩哔哩视频 ${resolvedBvid}` : '视频片段');

  useEffect(() => {
    return subscribeMediaPlay((activeId) => {
      if (activeId === playerId) return;
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    });
  }, [playerId]);

  if (invalidBilibili) return null;

  const activate = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    notifyMediaPlay(playerId);
    setLoaded(true);
  };

  if (loaded) {
    return (
      <div
        className={`media-video-player ${compact ? 'is-compact' : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        {isBilibili && resolvedBvid ? (
          <div className="media-video-frame">
            <iframe
              src={`https://player.bilibili.com/player.html?bvid=${encodeURIComponent(resolvedBvid)}&high_quality=1&danmaku=0`}
              title={label}
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          </div>
        ) : (
          <video
            ref={videoRef}
            className="media-native-video"
            src={src}
            poster={poster}
            controls
            autoPlay
            playsInline
            preload="metadata"
            aria-label={label}
            onPlay={() => notifyMediaPlay(playerId)}
          />
        )}
        {(title || bilibiliOriginHref) && (
          <div className="media-video-bar">
            <span className="media-provider-pill">{isBilibili ? 'BILIBILI' : 'VIDEO'}</span>
            <strong>{label}</strong>
            {bilibiliOriginHref && (
              <a
                className="media-video-origin"
                href={bilibiliOriginHref}
                target="_blank"
                rel="noreferrer noopener"
                onClick={(event) => event.stopPropagation()}
              >
                去 B站原站观看 ↗
              </a>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`media-video-shell ${compact ? 'is-compact' : ''}`}>
      <button
        type="button"
        className={`media-video-card ${compact ? 'is-compact' : ''} ${poster ? 'has-poster' : ''}`}
        onClick={activate}
        aria-label={`播放视频：${label}`}
      >
        {poster && (
          <img
            className="media-video-poster"
            src={poster}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        )}
        <span className="media-video-scrim" aria-hidden="true" />
        <span className="media-video-play" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="icon">
            <path d="M8 6.5v11l9.5-5.5L8 6.5Z" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <span className="media-video-meta">
          <span className="media-provider-pill">{isBilibili ? 'BILIBILI' : 'VIDEO'}</span>
          <strong className="media-video-title">{label}</strong>
          {duration && <span className="media-duration-pill">{duration}</span>}
        </span>
      </button>
      {bilibiliOriginHref && (
        <div className="media-video-bar">
          <span className="media-video-bar-note">外链画质受限？可直达原站观看</span>
          <a
            className="media-video-origin"
            href={bilibiliOriginHref}
            target="_blank"
            rel="noreferrer noopener"
            onClick={(event) => event.stopPropagation()}
          >
            去 B站原站观看 ↗
          </a>
        </div>
      )}
    </div>
  );
}

export type AudioPlayerBarProps = {
  src: string;
  title?: string;
  artist?: string;
  cover?: string;
  duration?: string;
  compact?: boolean;
};

export function AudioPlayerBar({
  src,
  title = '音频片段',
  artist,
  cover,
  duration,
  compact = false,
}: AudioPlayerBarProps) {
  const playerId = useId();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalTime, setTotalTime] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    return subscribeMediaPlay((activeId) => {
      if (activeId === playerId) return;
      const audio = audioRef.current;
      if (audio && !audio.paused) {
        audio.pause();
      }
    });
  }, [playerId]);

  const togglePlay = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const audio = audioRef.current;
      if (!audio) return;
      setError(false);
      if (audio.paused) {
        notifyMediaPlay(playerId);
        void audio.play().catch(() => {
          setPlaying(false);
          setError(true);
        });
      } else {
        audio.pause();
      }
    },
    [playerId],
  );

  const onSeek = (event: React.ChangeEvent<HTMLInputElement>) => {
    event.stopPropagation();
    const audio = audioRef.current;
    const next = Number(event.target.value);
    if (audio && Number.isFinite(next)) {
      audio.currentTime = next;
      setCurrentTime(next);
    }
  };

  const progressMax = totalTime > 0 ? totalTime : 100;
  const progressValue = totalTime > 0 ? Math.min(currentTime, totalTime) : 0;
  const displayDuration = totalTime > 0 ? formatSeconds(totalTime) : duration ?? '--:--';

  return (
    <div
      className={`media-audio-bar ${playing ? 'is-playing' : ''} ${compact ? 'is-compact' : ''}`}
      onClick={(event) => event.stopPropagation()}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onPlay={() => {
          notifyMediaPlay(playerId);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setTotalTime(event.currentTarget.duration || 0)}
        onError={() => {
          setPlaying(false);
          setError(true);
        }}
      />
      <button
        type="button"
        className="media-audio-toggle"
        onClick={togglePlay}
        aria-label={playing ? `暂停 ${title}` : `播放 ${title}`}
        aria-pressed={playing}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
            <rect x="6.5" y="5.5" width="3.8" height="13" rx="1" fill="currentColor" stroke="none" />
            <rect x="13.7" y="5.5" width="3.8" height="13" rx="1" fill="currentColor" stroke="none" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
            <path d="M8 6.2v11.6L18 12 8 6.2Z" fill="currentColor" stroke="none" />
          </svg>
        )}
      </button>
      {cover && <img className="media-audio-cover" src={cover} alt="" loading="lazy" decoding="async" />}
      <div className="media-audio-body">
        <div className="media-audio-head">
          <div className="media-audio-titles">
            <strong>{title}</strong>
            {artist && <span>{artist}</span>}
          </div>
          <span className="media-audio-time">
            {error ? '加载失败' : `${formatSeconds(currentTime)} / ${displayDuration}`}
          </span>
        </div>
        <input
          type="range"
          className="media-audio-scrub"
          min={0}
          max={progressMax}
          step={0.5}
          value={progressValue}
          onChange={onSeek}
          onClick={(event) => event.stopPropagation()}
          aria-label={`${title} 播放进度`}
          disabled={totalTime <= 0}
        />
      </div>
    </div>
  );
}

export function PostMediaPreviewList({
  media,
  compact = false,
}: {
  media?: PostMediaItem[];
  compact?: boolean;
}) {
  if (!media?.length) return null;
  return (
    <div
      className={`media-widget-list ${compact ? 'is-compact' : ''}`}
      onClick={(event) => event.stopPropagation()}
    >
      {media.map((item, index) => {
        const key = `${item.type}-${item.src}-${index}`;
        if (item.type === 'audio') {
          return (
            <AudioPlayerBar
              key={key}
              src={item.src}
              title={item.title ?? '音频片段'}
              artist={item.artist}
              cover={item.poster}
              duration={item.duration}
              compact={compact}
            />
          );
        }
        return (
          <VideoPreviewCard
            key={key}
            src={item.src}
            provider={item.type === 'bilibili' ? 'bilibili' : 'native'}
            bvid={item.type === 'bilibili' ? item.src : undefined}
            poster={item.poster}
            title={item.title}
            duration={item.duration}
            compact={compact}
          />
        );
      })}
    </div>
  );
}

export function DiaryMediaList({
  videos,
  audios,
  compact = false,
}: {
  videos?: DiaryVideo[];
  audios?: DiaryAudio[];
  compact?: boolean;
}) {
  if (!videos?.length && !audios?.length) return null;
  return (
    <div
      className={`media-widget-list ${compact ? 'is-compact' : ''}`}
      onClick={(event) => event.stopPropagation()}
    >
      {videos?.map((video, index) => (
        <VideoPreviewCard
          key={`video-${video.src}-${video.bvid ?? index}`}
          src={video.src}
          provider={video.provider ?? (video.bvid ? 'bilibili' : 'native')}
          bvid={video.bvid}
          poster={video.poster}
          title={video.title}
          duration={video.duration}
          compact={compact}
        />
      ))}
      {audios?.map((audio, index) => (
        <AudioPlayerBar
          key={`audio-${audio.src}-${index}`}
          src={audio.src}
          title={audio.title}
          artist={audio.artist}
          cover={audio.cover}
          duration={audio.duration}
          compact={compact}
        />
      ))}
    </div>
  );
}
