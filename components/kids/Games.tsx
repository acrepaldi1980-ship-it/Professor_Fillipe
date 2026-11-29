"use client";

// Two little games that work with ANY story of Filipe Kids (they are built from the story's own pictures): a memory game (find the pairs) and "what happened first?" (put the pictures in order).
// Touch only, sounds on every move, no points taken away, no timer, no ranking.
import { useEffect, useMemo, useState } from "react";
import { Art } from "@/components/kids/art";
import { Scene } from "@/components/kids/Scene";
import { TAP } from "@/lib/kids/art-ids";
import type { SceneT } from "@/lib/kids/scene";
import { t } from "@/lib/i18n";
import { getPlatform } from "@/lib/platform";

const seeded = (s: string) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; };
const shuffle = <T,>(a: T[], rnd: () => number) => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

/** Pictures the child can recognize: living things and objects of the story, never the sky. */
export function memoryPieces(scenes: SceneT[], n = 3): string[] {
  const skip = new Set(["sun", "moon", "stars", "star", "cloud", "rain", "rainbow", "wave", "hill", "rock", "stone", "jesus", "baby", "angel"]);
  const seen: string[] = [];
  for (const s of scenes) for (const it of s.items) if (!skip.has(it.id) && TAP[it.id as keyof typeof TAP] && !seen.includes(it.id)) seen.push(it.id);
  for (const f of ["sheep", "rabbit", "bird", "fish", "duck", "frog"]) if (seen.length < n && !seen.includes(f)) seen.push(f);
  return seen.slice(0, n);
}

export function MemoryGame({ pieces, seed, onDone }: { pieces: string[]; seed: string; onDone(): void }) {
  const snd = getPlatform().kidsSound;
  const cards = useMemo(() => shuffle(pieces.flatMap((p, i) => [{ id: `${i}a`, piece: p }, { id: `${i}b`, piece: p }]), seeded(seed)), [pieces, seed]);
  const [open, setOpen] = useState<string[]>([]);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [tries, setTries] = useState(0);
  const flip = (id: string) => {
    if (open.length >= 2 || open.includes(id) || done.has(cards.find((c) => c.id === id)!.piece)) return;
    snd.unlock(); snd.play("pop");
    const next = [...open, id]; setOpen(next);
    if (next.length === 2) {
      setTries((x) => x + 1);
      const [a, b] = next.map((x) => cards.find((c) => c.id === x)!);
      if (a.piece === b.piece) { setTimeout(() => { snd.play(TAP[a.piece as keyof typeof TAP]?.sfx ?? "chime"); snd.note(done.size + 2); setDone((d) => new Set(d).add(a.piece)); setOpen([]); }, 450); }
      else setTimeout(() => { snd.play("oops"); setOpen([]); }, 1000);
    }
  };
  const all = done.size === pieces.length;
  useEffect(() => { if (all) { snd.play("tada"); } }, [all, snd]);
  return (
    <div className="flex flex-col gap-3" data-testid="kids-memory">
      <p className="text-2xl font-bold">🧠 {t("kids.game.memory")}</p>
      <ul className="grid grid-cols-3 gap-3">
        {cards.map((c) => {
          const up = open.includes(c.id) || done.has(c.piece);
          return (
            <li key={c.id}>
              <button type="button" onClick={() => flip(c.id)} aria-label={up ? c.piece : t("kids.game.card")} className={`grid aspect-square w-full place-items-center rounded-2xl border-4 text-4xl shadow ${up ? "border-primary bg-white" : "border-white bg-primary/80"} ${done.has(c.piece) ? "kz-pop" : ""}`} data-testid="kids-card-game">
                {up ? <span className="block h-4/5 w-4/5"><Art id={c.piece} /></span> : <span aria-hidden>❓</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {all ? <><p className="rounded-2xl bg-white p-3 text-center text-xl font-bold text-black kz-pop" data-testid="kids-game-won">🎉 {t("kids.game.won")}</p><button type="button" className="min-h-16 rounded-2xl bg-primary px-6 text-xl font-bold text-primary-ink" onClick={onDone}>{t("kids.next")} ▶</button></>
        : <p className="text-sm text-muted">{t("kids.game.tries").replace("{n}", String(tries))}</p>}
      {!all && <button type="button" className="self-start text-sm underline" onClick={onDone}>{t("kids.game.skip")}</button>}
    </div>
  );
}

/** "What happened first?": touch the pictures in the order of the story. */
export function OrderGame({ scenes, seed, onDone }: { scenes: SceneT[]; seed: string; onDone(): void }) {
  const snd = getPlatform().kidsSound;
  const picks = useMemo(() => { const idx = scenes.length >= 3 ? [0, Math.floor((scenes.length - 1) / 2), scenes.length - 1] : scenes.map((_, i) => i); return idx.map((i) => ({ i, scene: scenes[i] })); }, [scenes]);
  const order = useMemo(() => shuffle(picks, seeded(seed + "o")), [picks, seed]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null);
  const want = picks[chosen.length]?.i;
  const touch = (i: number) => {
    snd.unlock();
    if (chosen.includes(i)) return;
    if (i === want) { snd.play("chime"); snd.note(chosen.length + 1); setChosen((c) => [...c, i]); setWrong(null); }
    else { snd.play("boing"); setWrong(i); setTimeout(() => setWrong(null), 700); }
  };
  const all = chosen.length === picks.length;
  useEffect(() => { if (all) snd.play("tada"); }, [all, snd]);
  return (
    <div className="flex flex-col gap-3" data-testid="kids-order">
      <p className="text-2xl font-bold">🔢 {t("kids.game.order")}</p>
      <ul className="flex flex-col gap-3">
        {order.map((p) => {
          const pos = chosen.indexOf(p.i);
          return (
            <li key={p.i} className="relative">
              <button type="button" onClick={() => touch(p.i)} className={`block w-full overflow-hidden rounded-2xl border-4 ${pos >= 0 ? "border-green-500" : wrong === p.i ? "border-red-300 kz-wiggle" : "border-white"} shadow`} data-testid="kids-order-scene">
                <Scene spec={p.scene} still />
              </button>
              {pos >= 0 && <span className="absolute left-2 top-2 grid h-12 w-12 place-items-center rounded-full bg-green-500 text-2xl font-extrabold text-white kz-pop">{pos + 1}</span>}
            </li>
          );
        })}
      </ul>
      {all ? <><p className="rounded-2xl bg-white p-3 text-center text-xl font-bold text-black kz-pop" data-testid="kids-game-won">🎉 {t("kids.game.won")}</p><button type="button" className="min-h-16 rounded-2xl bg-primary px-6 text-xl font-bold text-primary-ink" onClick={onDone}>{t("kids.next")} ▶</button></>
        : <p className="text-sm text-muted">{t("kids.game.order.help")}</p>}
      {!all && <button type="button" className="self-start text-sm underline" onClick={onDone}>{t("kids.game.skip")}</button>}
    </div>
  );
}
