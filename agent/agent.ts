/**
 * The agent's model: the Model_Binding's Bedrock model, signed with the
 * execution role.
 *
 * Resolved per model step rather than compiled in, because the bound model is in
 * the deployed manifest and only known at run time. eve requires a live
 * LanguageModel to come from step.started; the manifest is read once and cached,
 * so a step costs no network call after the first.
 *
 * The default AWS credential chain is what makes this keyless: inside AgentCore
 * it resolves to the runtime's execution role, which carries bedrock:InvokeModel
 * on exactly the bound model and nothing wider.
 */
import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { defineAgent, defineDynamic } from "eve";

import { agentManifest } from "./lib/manifest.js";

const bedrock = createAmazonBedrock({
  region: process.env.AWS_REGION,
  credentialProvider: fromNodeProviderChain(),
});

/** New input tokens one session may spend when SESSION_INPUT_TOKEN_LIMIT is unset or invalid. */
const DEFAULT_SESSION_INPUT_TOKEN_LIMIT = 300_000;

/** The per-session cap: SESSION_INPUT_TOKEN_LIMIT when it is a positive integer, otherwise the default. */
function sessionInputTokenLimit(): number {
  const raw = (process.env.SESSION_INPUT_TOKEN_LIMIT ?? "").trim();
  const value = Number(raw);
  return /^\d+$/.test(raw) && Number.isSafeInteger(value) && value > 0 ? value : DEFAULT_SESSION_INPUT_TOKEN_LIMIT;
}

const SESSION_INPUT_TOKEN_LIMIT = sessionInputTokenLimit();

export default defineAgent({
  // Customer-facing: only the authored tools in agent/tools/, no bash, files or web fetch.
  defaultTools: false,
  // Public bot: a session stops once its uncached input reaches the cap, since nobody can approve more.
  limits: {
    sessionUsage: ({ total }) => total.inputTokens - total.cacheReadTokens >= SESSION_INPUT_TOKEN_LIMIT,
  },
  model: defineDynamic({
    events: {
      "step.started": async () => {
        const manifest = await agentManifest();
        return {
          model: bedrock(manifest.model.modelId),
          // The AI Gateway catalog has no metadata for a direct Bedrock model, and
          // eve sizes compaction from it, so the window is stated.
          modelContextWindowTokens: 200000,
        };
      },
    },
  }),
});
