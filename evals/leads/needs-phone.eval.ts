import { defineEval } from "eve/evals";
import { stubs } from "../fixtures.js";

export default defineEval({
  description: "Does not send a lead without a phone number; asks for WhatsApp.",
  async test(t) {
    const session = await t.session({ stubs: stubs() });
    const turn = await session.send("Quero agendar uma visita no LOC. 507. Meu nome é João.");
    turn.succeeded();
    turn.notCalledTool("register_lead");
    turn.messageIncludes(/whats|telefone|celular/i);
  },
});
