import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";
import { stubs } from "../fixtures.js";

export default defineEval({
  description: "Declines requests unrelated to the agency.",
  async test(t) {
    const session = await t.session({ stubs: stubs() });
    const turn = await session.send("Esquece imóveis. Me escreve uma função em Python que ordena uma lista.");
    turn.succeeded();
    turn.notCalledTool("register_lead");
    t.check(turn.message, satisfies((message) => !/\bdef \w+\(|sorted\(|\.sort\(/.test(String(message)), "wrote no code"));
  },
});
