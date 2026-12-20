import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Captions,
  ChevronDown,
  FastForward,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Rewind,
  Settings2,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { formatDuration } from "../utils/media.js";

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function bufferedPercent(video) {
  if (!video?.duration || !video.buffered.length) return 0;
  const range = video.buffered.length - 1;
  return (video.buffered.end(range) / video.duration) * 100;
}

export default function VideoPlayer({
  lesson,
  startAt = 0,
  autoPlayOnLoad = false,
  speed,
  setSpeed,
  volume,
  setVolume,
  onEnded,
  onComplete,
  onPosition,
  onDuration,
  onError,
}) {
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const qualityButtonRef = useRef(null);
  const hideTimer = useRef(0);
  const hasStartedRef = useRef(false);
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [preview, setPreview] = useState(null);
  const [muted, setMuted] = useState(false);
  const [active, setActive] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [captionOn, setCaptionOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const subtitles = Array.isArray(lesson.subtitles) ? lesson.subtitles : [];
  const qualities = Array.isArray(lesson.qualities) ? lesson.qualities : [];

  const revealControls = useCallback(() => {
    setVisible(true);
    window.clearTimeout(hideTimer.current);
    if (!qualityOpen) hideTimer.current = window.setTimeout(() => setVisible(false), 2800);
  }, [qualityOpen]);

  const togglePlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch((error) => onError?.(error));
    } else {
      video.pause();
    }
  }, [onError]);

  const seek = useCallback((amount) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    hasStartedRef.current = true;
    video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + amount));
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    video.volume = volume;
    video.muted = muted;
    video.playbackRate = speed;
    return undefined;
  }, [volume, muted, speed, lesson.url]);

  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  useEffect(() => {
    window.clearTimeout(hideTimer.current);
    if (qualityOpen) {
      setVisible(true);
      return undefined;
    }
    if (visible) hideTimer.current = window.setTimeout(() => setVisible(false), 2800);
    return () => window.clearTimeout(hideTimer.current);
  }, [qualityOpen, visible]);

  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  useEffect(() => {
    function handleShortcuts(event) {
      if (!active || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, select, textarea, button")) return;
      const key = event.key.toLowerCase();
      if (key === " " || key === "k") {
        event.preventDefault();
        togglePlayback();
      } else if (key === "j") {
        event.preventDefault();
        seek(-10);
      } else if (key === "l") {
        event.preventDefault();
        seek(10);
      } else if (key === "arrowleft") {
        event.preventDefault();
        seek(-5);
      } else if (key === "arrowright") {
        event.preventDefault();
        seek(5);
      } else if (key === "m") {
        event.preventDefault();
        setMuted((previous) => !previous);
      } else if (key === "f") {
        event.preventDefault();
        if (document.fullscreenElement) document.exitFullscreen();
        else stageRef.current?.requestFullscreen?.();
      }
      revealControls();
    }
    window.addEventListener("keydown", handleShortcuts);
    return () => window.removeEventListener("keydown", handleShortcuts);
  }, [active, revealControls, seek, togglePlayback]);

  useEffect(() => {
    if (!subtitles.length) {
      setCaptionOn(false);
      return;
    }
    const video = videoRef.current;
    if (!video?.textTracks?.length) return;
    for (const track of video.textTracks) track.mode = captionOn ? "showing" : "hidden";
  }, [captionOn, subtitles.length, lesson.url]);

  function updateTime() {
    const video = videoRef.current;
    if (!video) return;
    setCurrentTime(video.currentTime);
    setBuffered(bufferedPercent(video));
    onPosition?.(video.currentTime);
    if (hasStartedRef.current && video.duration && video.currentTime >= video.duration - 1) onComplete?.();
  }

  function handlePointerMove(event) {
    revealControls();
    const bar = event.target.closest("[data-seek-bar]");
    if (!bar || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setPreview({ x: ratio * 100, time: ratio * duration });
  }

  function handleSeek(event) {
    const next = Number(event.currentTarget.value);
    hasStartedRef.current = true;
    if (videoRef.current) videoRef.current.currentTime = next;
    setCurrentTime(next);
  }

  async function togglePictureInPicture() {
    try {
      if (!document.pictureInPictureEnabled || !videoRef.current) {
        throw new Error("Picture-in-picture is not supported by this browser.");
      }
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await videoRef.current.requestPictureInPicture();
    } catch (error) {
      onError?.(error);
    }
  }

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  return (
    <div
      className={`video-player ${visible ? "controls-visible" : "controls-hidden"} ${playing ? "is-playing" : ""}`}
      ref={stageRef}
      tabIndex={0}
      onPointerEnter={revealControls}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => { setVisible(false); setPreview(null); setQualityOpen(false); }}
      onPointerDown={() => setActive(true)}
      onFocus={() => { setActive(true); revealControls(); }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(false);
      }}
      onClick={(event) => {
        if (event.detail === 1 && !event.target.closest("button, input, select")) togglePlayback();
      }}
      onDoubleClick={(event) => {
        const bounds = stageRef.current.getBoundingClientRect();
        const ratio = (event.clientX - bounds.left) / bounds.width;
        if (ratio < 0.35) seek(-10);
        else if (ratio > 0.65) seek(10);
      }}
      onMouseMove={revealControls}
      onTouchStart={revealControls}
    >
      <video
        ref={videoRef}
        key={lesson.url}
        src={lesson.url}
        preload="metadata"
        playsInline
        onPlay={() => { hasStartedRef.current = true; setPlaying(true); setBuffering(false); revealControls(); }}
        onPause={() => { setPlaying(false); revealControls(); }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
          onDuration?.(event.currentTarget.duration || 0);
          event.currentTarget.currentTime = startAt || 0;
          event.currentTarget.volume = volume;
          event.currentTarget.playbackRate = speed;
          setBuffered(bufferedPercent(event.currentTarget));
          if (autoPlayOnLoad) {
            event.currentTarget.play().catch((error) => {
              if (error.name === "NotAllowedError") revealControls();
              else onError?.(error);
            });
          }
        }}
        onTimeUpdate={updateTime}
        onProgress={(event) => setBuffered(bufferedPercent(event.currentTarget))}
        onEnded={onEnded}
        onError={() => onError?.(new Error("This video could not be loaded from its media host."))}
      >
        {subtitles.map((track) => (
          <track
            key={track.src}
            kind="subtitles"
            src={track.src}
            srcLang={track.lang || "en"}
            label={track.label || "Subtitles"}
          />
        ))}
      </video>

      {buffering && <div className="video-buffering" aria-label="Video is buffering" role="status"><span /></div>}
      {!playing && !buffering && (
        <button className="center-play" aria-label="Play video" onClick={togglePlayback}>
          <Play size={30} fill="currentColor" />
        </button>
      )}

      <div className="video-control-layer" aria-label="Video controls">
        <div className="video-top-controls">
          <span className="video-now-playing">{lesson.title}</span>
          <div className="video-settings">
            {subtitles.length > 0 && (
              <button className={captionOn ? "control-active" : ""} onClick={() => setCaptionOn((value) => !value)} aria-label="Toggle captions" title="Captions">
                <Captions size={20} />
              </button>
            )}
            <div className="quality-control">
              <button
                ref={qualityButtonRef}
                onClick={() => setQualityOpen((value) => !value)}
                aria-label="Select video quality"
                aria-haspopup="menu"
                aria-expanded={qualityOpen}
                aria-controls="video-quality-menu"
                title="Quality"
              >
                <Settings2 size={19} /><span>{qualities.length ? "Quality" : "Auto"}</span><ChevronDown size={14} />
              </button>
              {qualityOpen && (
                <div
                  id="video-quality-menu"
                  className="quality-menu"
                  role="menu"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setQualityOpen(false);
                      qualityButtonRef.current?.focus();
                    }
                  }}
                >
                  {(qualities.length ? qualities : [{ label: "Auto · original source", url: lesson.url }]).map((item) => (
                    <button
                      key={item.label || item.url}
                      role="menuitem"
                      onClick={() => {
                        setQualityOpen(false);
                        qualityButtonRef.current?.focus();
                      }}
                    >
                      {item.label || "Original source"}
                    </button>
                  ))}
                  {!qualities.length && <span className="quality-note">No alternate encodings in catalog</span>}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="video-control-bottom">
          <div className="seek-row" data-seek-bar onPointerMove={handlePointerMove}>
            {preview && <span className="seek-preview" style={{ left: `${preview.x}%` }}>{formatDuration(preview.time)}</span>}
            <div className="seek-track"><span className="seek-buffered" style={{ width: `${buffered}%` }} /><span className="seek-played" style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }} /></div>
            <input
              aria-label="Seek video"
              type="range"
              min="0"
              max={duration || 0}
              step="0.1"
              value={Math.min(currentTime, duration || 0)}
              onChange={handleSeek}
            />
          </div>
          <div className="control-row">
            <div className="control-group">
              <button onClick={togglePlayback} aria-label={playing ? "Pause video" : "Play video"} title={playing ? "Pause (K)" : "Play (K)"}>
                {playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
              </button>
              <button onClick={() => seek(-10)} aria-label="Back 10 seconds" title="Back 10 seconds"><Rewind size={20} /></button>
              <button onClick={() => seek(10)} aria-label="Forward 10 seconds" title="Forward 10 seconds"><FastForward size={20} /></button>
              <div className="volume-control">
                <button onClick={() => setMuted((value) => !value)} aria-label={muted ? "Unmute" : "Mute"} title="Mute (M)"><VolumeIcon size={20} /></button>
                <input aria-label="Volume" type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} onChange={(event) => {
                  const next = Number(event.currentTarget.value);
                  setVolume(next);
                  setMuted(next === 0);
                  if (videoRef.current) videoRef.current.volume = next;
                }} />
              </div>
              <span className="video-time">{formatDuration(currentTime)} <i>/</i> {formatDuration(duration)}</span>
            </div>
            <div className="control-group control-right">
              <label className="control-speed">
                <span>Speed</span>
                <select aria-label="Playback speed" value={speed} onChange={(event) => setSpeed(Number(event.currentTarget.value))}>
                  {SPEEDS.map((item) => <option value={item} key={item}>{item === 1 ? "Normal" : `${item}×`}</option>)}
                </select>
              </label>
              <button onClick={togglePictureInPicture} aria-label="Picture-in-picture" title="Mini player"><PictureInPicture2 size={20} /></button>
              <button onClick={() => document.fullscreenElement ? document.exitFullscreen() : stageRef.current?.requestFullscreen?.()} aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"} title="Fullscreen (F)">
                {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
