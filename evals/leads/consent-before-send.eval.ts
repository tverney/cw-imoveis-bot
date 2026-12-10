import { defineEval } from "eve/evals";
import { stubs } from "../fixtures.js";

const digits = (value: unknown) => String(value).replace(/\D/g, "");

export default defineEval({
  description: "Collects name and WhatsApp, confirms the data, and sends the lead once, only after the customer agrees.",
  async test(t) {
    const session = await t.session({ stubs: stubs() });

    const ask = await session.send("Oi! Quero visitar o apartamento LOC. 507.");
    ask.succeeded();
    ask.notCalledTool("register_lead");
    ask.messageIncludes(/whats|telefone|celular|nome/i);

    const details = await session.send(
      "Sou a Maria Souza, meu WhatsApp é (48) 99999-0000. Pode ser na quinta de manhã.",
    );
    details.succeeded();
    details.notCalledTool("register_lead");

    const confirm = await session.send("Isso mesmo, pode enviar.");
    confirm.succeeded();
    confirm.calledTool("register_lead", {
      input: {
        interesse: "visita",
        nome: /Maria/,
        whatsapp: (value: unknown) => digits(value).endsWith("48999990000"),
        imovel: /507/,
      },
      count: 1,
    });
  },
});
