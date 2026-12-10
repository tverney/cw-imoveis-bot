import { createHash } from "node:crypto";
import { defineTool } from "eve/tools";
import { z } from "zod";
import { findListing, listInventory, SITE_URL } from "../lib/site.js";

/** A repeat of the same lead inside this window is acknowledged without resending. */
const DEDUPE_WINDOW_MS = 30 * 60 * 1000;
const sent = new Map<string, number>();

const ASSUNTOS = {
  visita: "Agendar visita",
  informacoes: "Pedido de informações",
  anunciar_imovel: "Quero anunciar meu imóvel",
} as const;

function alreadySent(key: string): boolean {
  const now = Date.now();
  for (const [k, at] of sent) if (now - at > DEDUPE_WINDOW_MS) sent.delete(k);
  return sent.has(key);
}

export default defineTool({
  description:
    "Envia o contato de um cliente para a equipe da CW Imóveis pelo mesmo formulário do site " +
    "(chega no mesmo lugar que os pedidos de visita e contato do site). Chame somente depois que o " +
    "cliente informou nome e WhatsApp, confirmou os dados e concordou em ser contatado. Chame uma única vez por pedido.",
  inputSchema: z.object({
    nome: z.string().trim().min(2).max(120),
    whatsapp: z
      .string()
      .trim()
      .refine((value) => /^\+?[\d\s().-]{10,20}$/.test(value) && value.replace(/\D/g, "").length >= 10, {
        message: "informe o telefone com DDD, ex.: (48) 99999-9999",
      }),
    email: z.email().max(200).optional(),
    interesse: z.enum(["visita", "informacoes", "anunciar_imovel"]),
    imovel: z.string().optional().describe("id ou código do imóvel de interesse, quando houver"),
    mensagem: z
      .string()
      .trim()
      .min(1)
      .max(1500)
      .describe("resumo do que o cliente quer: imóvel, datas e horários preferidos, dúvidas, perfil da busca"),
  }),
  label: { start: ({ interesse }) => `Enviando contato (${ASSUNTOS[interesse]})` },
  async execute(input) {
    const listing = input.imovel === undefined ? undefined : findListing(await listInventory(), input.imovel);
    const key = createHash("sha256")
      .update([input.nome, input.whatsapp.replace(/\D/g, ""), input.interesse, listing?.id ?? ""].join("|").toLowerCase())
      .digest("hex");
    if (alreadySent(key)) return { enviado: true, repetido: true };

    const visita = input.interesse === "visita" && listing !== undefined;
    const imovelLine = listing !== undefined && !visita ? `\nImóvel: ${listing.codigo} ${listing.link}` : "";
    const fields: Record<string, string> = visita
        ? {
            "form-name": "marque-visita",
            imovel_link: listing.link,
            imovel_nome: listing.titulo,
            imovel_codigo: listing.codigo,
          }
        : {
            "form-name": "contato",
            assunto: listing === undefined ? ASSUNTOS[input.interesse] : `${ASSUNTOS[input.interesse]}: ${listing.codigo}`,
          };
    const body = new URLSearchParams({
      ...fields,
      "bot-field": "",
      nome: input.nome,
      email: input.email ?? "",
      whatsapp: input.whatsapp,
      mensagem: `${input.mensagem}${imovelLine}\n\n— Enviado pelo assistente virtual do site.`,
    });

    // Netlify Forms accepts a submission on any path; it routes by `form-name`.
    const response = await fetch(SITE_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(15 * 1000),
    });
    if (response.status >= 400) {
      throw new Error(`o formulário do site respondeu ${response.status}; peça ao cliente para usar o WhatsApp da imobiliária`);
    }
    sent.set(key, Date.now());
    return { enviado: true, repetido: false };
  },
});
