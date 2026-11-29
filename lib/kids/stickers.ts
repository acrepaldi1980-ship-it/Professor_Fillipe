// The sticker album: a sticker for every story finished. Kept only on this device, for the child who is playing (no ranking, no sharing, nothing sent anywhere).
import { getPlatform } from "@/lib/platform";
import { getKidsSession } from "./lock";

export interface Sticker { id: string; title: string; art: string; at: number }
const key = (profileId: string) => `kids:stickers:${profileId}`;
export async function getStickers(): Promise<Sticker[]> {
  const s = await getKidsSession(); if (!s) return [];
  return (await getPlatform().store.get<Sticker[]>(key(s.profile.id)).catch(() => null)) ?? [];
}
export async function addSticker(id: string, title: string, art: string): Promise<void> {
  const s = await getKidsSession(); if (!s) return;
  const list = await getStickers();
  if (list.some((x) => x.id === id)) return;
  await getPlatform().store.set(key(s.profile.id), [...list, { id, title, art, at: Date.now() }]);
}
