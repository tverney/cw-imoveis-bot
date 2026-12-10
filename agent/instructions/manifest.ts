/**
 * The prompts a Member wrote in Agentify, applied as system instructions.
 *
 * Read from the deployed manifest at the start of each session, so editing a
 * prompt in Agentify and redeploying changes this agent without regenerating its
 * source. `system` is required by the descriptor; `output.contract` is optional
 * and contributes nothing when unset.
 */
import { defineDynamic, defineInstructions } from "eve/instructions";

import { agentManifest, promptText } from "../lib/manifest.js";

export default defineDynamic({
  events: {
    "session.started": async () => {
      const manifest = await agentManifest();
      const parts = [promptText(manifest, "system"), promptText(manifest, "output.contract")].filter(
        (part) => part !== "",
      );
      if (parts.length === 0) return null;
      return defineInstructions({ role: "system", content: parts.join("\n\n") });
    },
  },
});
