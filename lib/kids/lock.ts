// The "Kids lock" of this device: while a child is using the app, every screen other than /kids is closed; only the guardian's PIN opens them again.
// The token lives in the platform store (never in a cookie) and is also required by the server for every child call.
import { getPlatform } from "@/lib/platform";

const KEY = "kids:session";
export interface KidsSession { token: string; profile: { id: string; nickname: string; age_band: "3-5" | "6-8" | "9-11" } }
export const getKidsSession = () => getPlatform().store.get<KidsSession>(KEY).catch(() => null);
export const setKidsSession = (s: KidsSession) => getPlatform().store.set(KEY, s);
export const clearKidsSession = () => getPlatform().store.remove(KEY);
/** Where a locked device may go: the Kids area and nothing else. */
export const allowedWhileLocked = (pathname: string) => pathname === "/kids" || pathname.startsWith("/kids/");
