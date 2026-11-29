"use client";

// One picture of a Kids story: sky, ground, animated pieces, and sounds when the child touches them. No text to read: it is made to be looked at and touched.
import { useCallback, useEffect, useRef, useState } from "react";
import { Art } from "@/components/kids/art";
import { TAP } from "@/lib/kids/art-ids";
import type { SceneT } from "@/lib/kids/scene";
import { getLanguage } from "@/lib/i18n";
import { getPlatform } from "@/lib/platform";

const SKY: Record<SceneT["sky"], string> = {
  day: "linear-gradient(#7fd0ff, #dff4ff)", dawn: "linear-gradient(#ffb48a, #ffe6c9 55%, #cfeeff)", sunset: "linear-gradient(#ff8f6b, #ffc98f 55%, #ffe9b8)",
  night: "linear-gradient(#0d1744, #26357a 70%, #3d4d94)", sea: "linear-gradient(#6ec6f5, #d9f4ff)", storm: "linear-gradient(#8aa3b7, #cbd8e2)",
  desert: "linear-gradient(#ffd27a, #fff1c9)", indoor: "linear-gradient(#ffe2b8, #fff3de)",
};
const GROUND_NIGHT = "linear-gradient(#2f6e49, #1d4a33)";
const GROUND: Record<Exclude<SceneT["ground"], "none" | "water">, string> = { grass: "linear-gradient(#8bd96d, #5db84b)", sand: "linear-gradient(#f5d890, #e5bd6a)", hills: "linear-gradient(#7fcf68, #55aa45)" };

export interface SceneProps {
  spec: SceneT;
  /** Called when the child touches a piece that makes a sound (the player counts the friends found). */
  onTapItem?: (index: number) => void;
  /** Quiet scene (bedtime): slower, no tap bubbles pulsing. */
  calm?: boolean;
  /** A small preview: no sounds, no animation, not touchable. */
  still?: boolean;
  className?: string;
}

export function Scene({ spec, onTapItem, calm, still, className = "" }: SceneProps) {
  const lang = getLanguage();
  const [bubbles, setBubbles] = useState<{ id: number; x: number; y: number; text: string }[]>([]);
  const [wiggle, setWiggle] = useState<Record<number, number>>({});
  const [tapped, setTapped] = useState<Set<number>>(new Set());
  const next = useRef(1);
  const snd = getPlatform().kidsSound;

  // the sound of the place (birds, waves, rain...) while the picture is on screen
  useEffect(() => {
    if (still || spec.ambient === "none") return;
    const name = spec.ambient === "rain" ? "rain" : spec.ambient;
    snd.loop(name as "rain" | "waves" | "wind" | "night" | "fire" | "birds", name === "birds" ? 0.5 : 0.6);
    return () => snd.stopLoop(name);
  }, [spec.ambient, still, snd]);

  const touch = useCallback((i: number) => {
    const it = spec.items[i];
    const tap = TAP[it.id as keyof typeof TAP];
    snd.unlock();
    snd.play(tap?.sfx ?? "pop");
    setWiggle((w) => ({ ...w, [i]: (w[i] ?? 0) + 1 }));
    setTapped((t) => new Set(t).add(i));
    const b = { id: next.current++, x: it.x, y: Math.max(8, it.y - it.s * 0.9), text: tap?.say[lang] ?? "" };
    setBubbles((l) => [...l.slice(-3), b]);
    setTimeout(() => setBubbles((l) => l.filter((x) => x.id !== b.id)), 1600);
    onTapItem?.(i);
  }, [spec.items, snd, lang, onTapItem]);

  return (
    <div className={`relative w-full select-none overflow-hidden rounded-3xl ${className}`} style={{ background: SKY[spec.sky], aspectRatio: "4 / 3" }} data-testid="kids-scene">
      {/* ground */}
      {spec.ground === "water" ? (
        <div className="absolute inset-x-0 bottom-0 h-[34%]" style={{ background: spec.sky === "night" ? "linear-gradient(#25508a, #142f5c)" : "linear-gradient(#58b6ee, #2c86cc)" }}><svg aria-hidden viewBox="0 0 100 10" preserveAspectRatio="none" className="kz-wave absolute -top-3 left-[-6%] h-4 w-[112%]"><path d="M0 6 Q6 0 12 6 T24 6 T36 6 T48 6 T60 6 T72 6 T84 6 T96 6 T108 6 V10 H0Z" fill={spec.sky === "night" ? "#25508a" : "#58b6ee"} /></svg></div>
      ) : spec.ground !== "none" ? <div className="absolute inset-x-0 bottom-0 h-[26%] rounded-t-[50%]" style={{ background: spec.sky === "night" ? GROUND_NIGHT : GROUND[spec.ground], transform: "scaleX(1.4)" }} /> : null}
      {[...spec.items.keys()].sort((a, b) => spec.items[a].y - spec.items[b].y).map((i) => {
        const it = spec.items[i];
        const interactive = !still && !!TAP[it.id as keyof typeof TAP];
        const w = wiggle[i] ?? 0;
        return (
          <button
            key={`${i}-${it.id}`}
            type="button"
            tabIndex={interactive ? 0 : -1}
            disabled={!interactive}
            onClick={() => touch(i)}
            aria-label={TAP[it.id as keyof typeof TAP]?.say[lang] || it.id}
            className={`absolute grid place-items-center border-0 bg-transparent p-0 ${interactive ? "cursor-pointer" : "cursor-default"} ${still ? "" : "kz-pop"}`}
            style={{ left: `${it.x}%`, bottom: `${100 - it.y}%`, width: `${it.s}%`, minWidth: interactive ? 44 : undefined, aspectRatio: "1 / 1", transform: `translateX(-50%) ${it.flip ? "scaleX(-1)" : ""}`, animationDelay: `${(i * 0.09).toFixed(2)}s`, zIndex: Math.round(it.y) }}
          >
            <span key={w} className={w ? "kz-wiggle block h-full w-full" : "block h-full w-full"} style={calm ? { animationDuration: "1.2s" } : undefined}>
              <Art id={it.id} c={it.c} />
            </span>
            {interactive && !tapped.has(i) && !calm && <span aria-hidden className="pointer-events-none absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-white/90 text-sm shadow kz-pulse">✨</span>}
          </button>
        );
      })}
      {bubbles.map((b) => b.text && (
        <span key={b.id} aria-hidden className="kz-rise pointer-events-none absolute z-50 -translate-x-1/2 rounded-full bg-white px-3 py-1 text-base font-bold text-black shadow-lg" style={{ left: `${b.x}%`, bottom: `${100 - b.y}%`, animation: "kz-rise 1.5s ease-out forwards" }}>{b.text}</span>
      ))}
    </div>
  );
}

/** How many pieces of a scene make a sound (the "friends to find"). */
export const friendsOf = (spec: SceneT) => spec.items.map((it, i) => (TAP[it.id as keyof typeof TAP] ? i : -1)).filter((i) => i >= 0);
