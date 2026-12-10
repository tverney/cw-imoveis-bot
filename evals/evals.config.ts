import { defineEvalConfig } from "eve/evals";

export default defineEvalConfig({
  // Each eval holds a multi-turn Bedrock conversation; keep throttling low.
  maxConcurrency: 2,
  timeoutMs: 3 * 60 * 1000,
  setup() {
    // Any tool call an eval forgot to stub fails against a dead origin instead of the real site,
    // so a test can never send a lead to the agency.
    process.env.CW_SITE_URL = "http://127.0.0.1:9/";
  },
});
