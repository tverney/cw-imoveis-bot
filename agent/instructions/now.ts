/**
 * Adds the current date and opening status at the start of every turn.
 *
 * User role, so it is appended to history and the cached system prefix stays unchanged.
 */
import { defineDynamic, defineInstructions } from "eve/instructions";
import { describeNow } from "../lib/clock.js";

export default defineDynamic({
  events: {
    "turn.started": () => defineInstructions({ role: "user", content: describeNow() }),
  },
});
