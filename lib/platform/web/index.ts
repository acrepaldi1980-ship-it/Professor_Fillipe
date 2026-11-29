import type { Platform } from "../types";
import { WebMediaSession } from "./media-session";
import { WebKidsSound } from "./kids-sound";
import { WebAudioPlayer } from "./audio-player";
import { WebMicrophone } from "./microphone";
import { WebAmbience } from "./ambience";
import { WebSpeech } from "./speech";
import { WebDeepLinks, WebFiles, WebHaptics, WebLocalStore, WebPurchases, WebPush, WebShare, WebStatusBar } from "./misc";

export function createWebPlatform(): Platform {
  return {
    name: "web",
    microphone: new WebMicrophone(),
    audioPlayer: new WebAudioPlayer(),
    speech: new WebSpeech(),
    ambience: new WebAmbience(),
    push: new WebPush(),
    store: new WebLocalStore(),
    share: new WebShare(),
    files: new WebFiles(),
    deepLinks: new WebDeepLinks(),
    purchases: new WebPurchases(),
    haptics: new WebHaptics(),
    statusBar: new WebStatusBar(),
    mediaSession: new WebMediaSession(),
    kidsSound: new WebKidsSound(),
  };
}
