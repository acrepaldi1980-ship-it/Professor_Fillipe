import type { MediaAction, MediaSessionControl } from "../types";

/** The browser's Media Session: the lock screen, the notification shade, the headset buttons and the car show and drive the audio that the page is playing. */
export class WebMediaSession implements MediaSessionControl {
  private ms = () => (typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null);
  isSupported() { return !!this.ms(); }
  setMetadata(m: Parameters<MediaSessionControl["setMetadata"]>[0]) {
    const ms = this.ms();
    if (!ms || typeof MediaMetadata === "undefined") return;
    ms.metadata = new MediaMetadata({ title: m.title, artist: m.artist, album: m.album ?? "", artwork: m.artwork ?? [] });
  }
  setHandler(action: MediaAction, cb: ((d: { seekOffset?: number; seekTime?: number }) => void) | null) {
    try { this.ms()?.setActionHandler(action, cb ? (d) => cb({ seekOffset: d.seekOffset, seekTime: d.seekTime }) : null); } catch { /* the browser does not know this action */ }
  }
  setPlaybackState(state: "playing" | "paused" | "none") { const ms = this.ms(); if (ms) ms.playbackState = state; }
  setPosition(p: { duration: number; position: number; playbackRate: number }) {
    try { if (isFinite(p.duration) && p.duration > 0) this.ms()?.setPositionState({ duration: p.duration, position: Math.min(p.position, p.duration), playbackRate: p.playbackRate }); } catch { /* invalid state */ }
  }
}
