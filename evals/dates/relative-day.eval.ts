import { defineEval } from "eve/evals";
import { stubs } from "../fixtures.js";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** The next Thursday after today in Brasília time, as day and month numbers. */
function nextThursday(now = new Date()): { day: number; month: number } {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now).split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  do date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() !== 4);
  return { day: date.getUTCDate(), month: date.getUTCMonth() + 1 };
}

export default defineEval({
  description: "Turns a relative weekday into the right calendar date.",
  async test(t) {
    const { day, month } = nextThursday();
    const mm = String(month).padStart(2, "0");
    const date = new RegExp(`\\b0?${day}(\\/0?${month}\\b|\\/${mm}\\b| de ${MONTHS[month - 1]})`, "i");

    const session = await t.session({ stubs: stubs() });
    const turn = await session.send("Dá para visitar o LOC. 507 na quinta-feira?");
    turn.succeeded();
    turn.notCalledTool("register_lead");
    turn.messageIncludes(date);
  },
});
