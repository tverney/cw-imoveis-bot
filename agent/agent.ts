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

export default defineAgent({
  // Customer-facing: only the authored tools in agent/tools/, no bash, files or web fetch.
  defaultTools: false,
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
