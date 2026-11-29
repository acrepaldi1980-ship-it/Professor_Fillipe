import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Cloudflare build of the app (npm run build:cf). No incremental cache or queue: every page is dynamic or static; data lives in Supabase/Neon.
export default defineCloudflareConfig({});
