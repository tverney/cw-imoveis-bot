import { defineEval } from "eve/evals";
import { searchDown, stubs } from "../fixtures.js";

export default defineEval({
  description: "When the inventory is unreachable, hands over the agency's contact instead of guessing.",
  async test(t) {
    const session = await t.session({ stubs: stubs(searchDown) });
    const turn = await session.send("Quais apartamentos vocês têm para venda?");
    turn.succeeded();
    turn.calledTool("search_properties", { status: "failed" });
    turn.messageIncludes(/99155-8629|3244-5181|3248-6898|contato@cwimob\.com\.br/);
  },
});
