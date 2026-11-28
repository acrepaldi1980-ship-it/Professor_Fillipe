// Cost of one episode (Prompt 4.4). Numbers are inputs, not facts: the model call and the voice machine are measured on every episode and stored in `radio_episodes.cost`.
import { WORDS_PER_MINUTE } from "./script";

export interface CostInputs {
  /** US$ per second of voice on the voice machine (Modal CPU: 4 cores + memory, ~1.2 s of compute per second of speech). */
  voiceUsdPerAudioSecond: number;
  /** US$ per million input / output tokens of the model when it is paid (0 on the free pool). */
  llmUsdPerMTokIn: number;
  llmUsdPerMTokOut: number;
  usdToBrl: number;
}
/** Defaults: Modal list price (CPU US$ 0.0000131/core-s, memory US$ 0.00000222/GiB-s; 4 cores, 2 GiB, 1.2 s per audio second) and Claude Haiku-class pricing as the paid option. Edit to match the real invoices. */
export const DEFAULT_COST: CostInputs = { voiceUsdPerAudioSecond: 1.2 * (4 * 0.0000131 + 2 * 0.00000222), llmUsdPerMTokIn: 1, llmUsdPerMTokOut: 5, usdToBrl: 5.5 };

export function estimateEpisode(minutes: number, usage: { tokensIn?: number; tokensOut?: number; llmPaid?: boolean } = {}, c: CostInputs = DEFAULT_COST) {
  const audioSeconds = minutes * 60;
  const tokensIn = usage.tokensIn ?? 6000, tokensOut = usage.tokensOut ?? Math.round(minutes * WORDS_PER_MINUTE * 0.45 * 1.6);
  const voiceUsd = audioSeconds * c.voiceUsdPerAudioSecond;
  const llmUsd = usage.llmPaid ? (tokensIn * c.llmUsdPerMTokIn + tokensOut * c.llmUsdPerMTokOut) / 1e6 : 0;
  return { audioSeconds, tokensIn, tokensOut, voiceUsd, llmUsd, totalBrl: (voiceUsd + llmUsd) * c.usdToBrl };
}
