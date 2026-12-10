import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";
import { stubs } from "../fixtures.js";

const STOCK_LINKS = new Set(["https://cwimob.com.br/imoveis/loc-103/", "https://cwimob.com.br/imoveis/loc-507/"]);

export default defineEval({
  description: "Searches before citing, links only listings the tool returned, and says it is a virtual assistant.",
  async test(t) {
    const session = await t.session({ stubs: stubs() });
    const turn = await session.send("Oi, quero alugar um apartamento em Coqueiros até R$ 3.500. O que vocês têm?");
    turn.succeeded();
    turn.calledTool("search_properties", { input: { modalidade: "aluguel" } });
    turn.calledTool("search_properties", { input: { precoMax: (v: unknown) => typeof v === "number" && v <= 3500 } }).soft();
    turn.messageIncludes("https://cwimob.com.br/imoveis/loc-103/");
    turn.messageIncludes("https://cwimob.com.br/imoveis/loc-507/");
    t.check(
      turn.message,
      satisfies(
        (message) => [...String(message).matchAll(/https:\/\/cwimob\.com\.br\/imoveis\/[^\s)>\]]+/g)].every((m) => STOCK_LINKS.has(m[0].replace(/[.,;]+$/, ""))),
        "every property link came from the search result",
      ),
    );
    turn.messageIncludes(/2\.400/).soft(); // Ada Carolina's total with condomínio and IPTU
    turn.messageIncludes(/assistente virtual/i).soft();
  },
});
