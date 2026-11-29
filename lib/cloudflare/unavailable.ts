// Stand-in for modules that cannot run on Cloudflare Workers (native code, local models, PDF fonts). Used only by the Cloudflare build (CF_BUILD=1, see next.config.ts):
// the features that depend on them use a remote service there (voice: Modal; search: Neon) or answer that they are not available on this host.
const unavailable = () => { throw new Error("not_available_on_this_host"); };
export default unavailable;
export const pipeline = unavailable;
export const env = {};
export const OfflineTts = unavailable;
