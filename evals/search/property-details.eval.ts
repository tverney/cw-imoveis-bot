import { defineEval } from "eve/evals";
import { stubs } from "../fixtures.js";

export default defineEval({
  description: "Answers a detail question from get_property's description.",
  async test(t) {
    const session = await t.session({ stubs: stubs() });
    const turn = await session.send("O LOC. 507 aceita fiador? E tem piscina no condomínio?");
    turn.succeeded();
    turn.calledTool("get_property");
    turn.messageIncludes(/fiador/i);
    turn.messageIncludes(/piscina/i);
  },
});
