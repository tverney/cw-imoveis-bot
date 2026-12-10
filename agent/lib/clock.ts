/**
 * The current date and the agency's opening status in Florianópolis time.
 */

const TIME_ZONE = "America/Sao_Paulo";
/** Weekdays the agency is open (0 = Sunday) and its opening hours. */
const OPEN_DAYS = new Set([1, 2, 3, 4, 5]);
const OPENS_AT = 9;
const CLOSES_AT = 18;
const UPCOMING_DAYS = 7;

const WEEKDAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

interface LocalDate {
  /** Calendar date at UTC midnight, used only for day arithmetic. */
  readonly day: Date;
  readonly hour: number;
  readonly minute: number;
}

function local(now: Date): LocalDate {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    day: new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day))),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * 24 * 60 * 60 * 1000);
}

const pad = (value: number) => String(value).padStart(2, "0");
const ddmm = (day: Date) => `${pad(day.getUTCDate())}/${pad(day.getUTCMonth() + 1)}`;
const weekday = (day: Date) => WEEKDAYS[day.getUTCDay()]!;

/** A context note with the date, time, opening status and the next seven dates. */
export function describeNow(now: Date = new Date()): string {
  const { day, hour, minute } = local(now);
  const openToday = OPEN_DAYS.has(day.getUTCDay());
  const openNow = openToday && hour >= OPENS_AT && hour < CLOSES_AT;

  let status: string;
  if (openNow) {
    status = `A imobiliária está aberta agora (fecha às ${CLOSES_AT}h).`;
  } else if (openToday && hour < OPENS_AT) {
    status = `A imobiliária está fechada; abre hoje às ${OPENS_AT}h.`;
  } else {
    let next = addDays(day, 1);
    while (!OPEN_DAYS.has(next.getUTCDay())) next = addDays(next, 1);
    const when = next.getTime() === addDays(day, 1).getTime() ? "amanhã" : weekday(next);
    status = `A imobiliária está fechada; abre ${when}, ${ddmm(next)}, às ${OPENS_AT}h.`;
  }

  const upcoming = Array.from({ length: UPCOMING_DAYS }, (_, index) => {
    const date = addDays(day, index + 1);
    return `${weekday(date)} ${ddmm(date)}`;
  }).join(", ");

  return [
    "[Contexto automático do sistema, não escrito pelo cliente]",
    `Agora: ${weekday(day)}, ${ddmm(day)}/${day.getUTCFullYear()}, ${pad(hour)}:${pad(minute)} (horário de Brasília).`,
    status,
    `Próximos dias: ${upcoming}.`,
  ].join("\n");
}
