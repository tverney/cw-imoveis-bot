import { defineTool } from "eve/tools";
import { z } from "zod";
import { fold, listInventory, type Listing } from "../lib/site.js";

const MAX_RESULTS = 15;

/** The listing fields the model needs to present a match. */
function summary(listing: Listing) {
  const { descricao: _descricao, mobilia: _mobilia, ...rest } = listing;
  return rest;
}

export default defineTool({
  description:
    "Busca imóveis no estoque atual do site cwimob.com.br. Todos os filtros são opcionais e combinados com E. " +
    "Use sempre esta ferramenta antes de citar qualquer imóvel, preço ou disponibilidade. " +
    "Para aluguel, `preco` é o aluguel mensal e `totalMensal` soma condomínio e IPTU. " +
    "Quando nada for encontrado, a resposta traz os bairros e tipos disponíveis para sugerir alternativas.",
  inputSchema: z.object({
    modalidade: z.enum(["venda", "aluguel"]).optional().describe("venda (compra) ou aluguel (locação)"),
    tipo: z.string().optional().describe("ex.: apartamento, casa, terreno, cobertura"),
    bairro: z.string().optional().describe("bairro ou cidade, ex.: Coqueiros, Itaguaçu, Kobrasol"),
    precoMin: z.number().nonnegative().optional().describe("valor mínimo em reais"),
    precoMax: z.number().positive().optional().describe("valor máximo em reais (aluguel mensal ou preço de venda)"),
    quartosMin: z.number().int().nonnegative().optional(),
    banheirosMin: z.number().int().nonnegative().optional(),
    vagasMin: z.number().int().nonnegative().optional(),
    areaMin: z.number().nonnegative().optional().describe("área mínima em m²"),
    texto: z.string().optional().describe("trecho do nome do empreendimento ou do código, ex.: Argus, LOC 507"),
    ordenar: z.enum(["menor_preco", "maior_preco", "recentes"]).optional(),
    limite: z.number().int().min(1).max(MAX_RESULTS).optional().describe(`padrão 8, máximo ${MAX_RESULTS}`),
  }),
  label: { start: () => "Buscando imóveis" },
  async execute(input) {
    const listings = await listInventory();
    const atLeast = (value: number | null, min: number | undefined) => min === undefined || (value !== null && value >= min);
    const tipo = input.tipo === undefined ? undefined : fold(input.tipo);
    const bairro = input.bairro === undefined ? undefined : fold(input.bairro);
    const texto = input.texto === undefined ? undefined : fold(input.texto).replace(/[^a-z0-9]/g, "");

    const matches = listings.filter(
      (listing) =>
        (input.modalidade === undefined || listing.modalidade === input.modalidade) &&
        (tipo === undefined || fold(`${listing.tipo ?? ""} ${listing.titulo}`).includes(tipo)) &&
        (bairro === undefined || fold(`${listing.bairro ?? ""} ${listing.titulo}`).includes(bairro)) &&
        atLeast(listing.preco, input.precoMin) &&
        (input.precoMax === undefined || (listing.preco !== null && listing.preco <= input.precoMax)) &&
        atLeast(listing.quartos, input.quartosMin) &&
        atLeast(listing.banheiros, input.banheirosMin) &&
        atLeast(listing.vagas, input.vagasMin) &&
        atLeast(listing.areaM2, input.areaMin) &&
        (texto === undefined ||
          fold(`${listing.titulo} ${listing.codigo} ${listing.id}`).replace(/[^a-z0-9]/g, "").includes(texto)),
    );

    const price = (listing: Listing) => listing.preco ?? Number.POSITIVE_INFINITY;
    if (input.ordenar === "menor_preco") matches.sort((a, b) => price(a) - price(b));
    else if (input.ordenar === "maior_preco") matches.sort((a, b) => (b.preco ?? 0) - (a.preco ?? 0));
    else matches.sort((a, b) => (b.publicadoEm ?? "").localeCompare(a.publicadoEm ?? ""));

    const limite = input.limite ?? 8;
    const result = {
      totalEncontrado: matches.length,
      totalNoEstoque: listings.length,
      imoveis: matches.slice(0, limite).map(summary),
    };
    if (matches.length > 0) return result;

    // Nothing matched: show what exists so the model can offer alternatives.
    const pool = input.modalidade === undefined ? listings : listings.filter((l) => l.modalidade === input.modalidade);
    const prices = pool.map((l) => l.preco).filter((p) => p !== null);
    const bairros = new Map<string, string>();
    for (const l of pool) if (l.bairro !== null && !bairros.has(fold(l.bairro))) bairros.set(fold(l.bairro), l.bairro);
    return {
      ...result,
      disponivel: {
        bairros: [...bairros.values()].sort(),
        tipos: [...new Set(pool.map((l) => l.tipo).filter((t) => t !== null))].sort(),
        faixaDePreco: prices.length === 0 ? null : { min: Math.min(...prices), max: Math.max(...prices) },
      },
    };
  },
});
