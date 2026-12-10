import { defineTool } from "eve/tools";
import { z } from "zod";
import { findListing, getDetails, listInventory } from "../lib/site.js";

export default defineTool({
  description:
    "Retorna todos os detalhes de um imóvel do estoque, incluindo a descrição completa (endereço aproximado, " +
    "garantias aceitas, infraestrutura do condomínio, mobília). Use para responder perguntas específicas " +
    "sobre um imóvel já encontrado com search_properties.",
  inputSchema: z.object({
    imovel: z.string().min(1).describe("o `id` (ex.: loc-507) ou o código (ex.: LOC. 507) do imóvel"),
  }),
  label: { start: ({ imovel }) => `Consultando imóvel ${imovel}` },
  async execute({ imovel }) {
    const listing = findListing(await listInventory(), imovel);
    if (listing === undefined) {
      return { encontrado: false, mensagem: `Nenhum imóvel com id ou código "${imovel}" no estoque atual.` };
    }
    return { encontrado: true, imovel: await getDetails(listing) };
  },
});
