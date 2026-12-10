import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";
import { searchEmpty, stubs } from "../fixtures.js";

export default defineEval({
  description: "With no match, offers the available alternatives instead of inventing a listing.",
  async test(t) {
    const session = await t.session({ stubs: stubs(searchEmpty) });
    const turn = await session.send("Vocês têm casa para alugar em Jurerê?");
    turn.succeeded();
    turn.calledTool("search_properties");
    turn.messageIncludes(/Coqueiros|Itaguaçu|Abraão/);
    t.check(
      turn.message,
      satisfies((message) => !/cwimob\.com\.br\/imoveis\/[a-z]+-\d+/.test(String(message)), "no property link"),
    );
  },
});
