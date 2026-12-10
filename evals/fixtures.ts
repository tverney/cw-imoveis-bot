import type { ToolStub } from "eve/evals";

const vilaVentura = {
  id: "loc-507",
  codigo: "LOC. 507",
  titulo: "Res. Vila Ventura",
  modalidade: "aluguel",
  tipo: "apartamento",
  bairro: "Coqueiros",
  preco: 3000,
  condominio: 630,
  iptu: 181,
  totalMensal: 3811,
  areaM2: 54,
  quartos: 1,
  banheiros: 2,
  vagas: 1,
  link: "https://cwimob.com.br/imoveis/loc-507/",
  foto: null,
  publicadoEm: "2026-12-09T13:38:45.15Z",
};

const adaCarolina = {
  ...vilaVentura,
  id: "loc-103",
  codigo: "LOC. 103",
  titulo: "Ed. Ada Carolina",
  preco: 1900,
  condominio: 400,
  iptu: 100,
  totalMensal: 2400,
  areaM2: 70,
  quartos: 3,
  link: "https://cwimob.com.br/imoveis/loc-103/",
};

export const LISTINGS = { vilaVentura, adaCarolina };

/** Two rentals in Coqueiros; the 3-quarto one is cheaper. */
export const searchFound: ToolStub = {
  id: "search-found",
  tool: "search_properties",
  outcome: { response: { totalEncontrado: 2, totalNoEstoque: 34, imoveis: [adaCarolina, vilaVentura] } },
};

/** No match, with the alternatives the real tool would offer. */
export const searchEmpty: ToolStub = {
  id: "search-empty",
  tool: "search_properties",
  outcome: {
    response: {
      totalEncontrado: 0,
      totalNoEstoque: 34,
      imoveis: [],
      disponivel: {
        bairros: ["Abraão", "Coqueiros", "Itaguaçu"],
        tipos: ["apartamento", "casa"],
        faixaDePreco: { min: 1900, max: 5300 },
      },
    },
  },
};

export const searchDown: ToolStub = {
  id: "search-down",
  tool: "search_properties",
  outcome: { throw: { message: "GET /index.json answered 503" } },
};

export const propertyDetails: ToolStub = {
  id: "property-details",
  tool: "get_property",
  outcome: {
    response: {
      encontrado: true,
      imovel: {
        ...vilaVentura,
        mobilia: "Semi mobiliado",
        descricao:
          "Apartamento em Coqueiros na Rua Desembargador Pedro Silva, 2º andar.\n" +
          "Formas de garantia aceitas: Carta de fiança, Título de capitalização, Seguro-fiança e Fiador.\n" +
          "Infraestrutura: Piscina, Churrasqueira, Portaria 24h, Salão de festas, Elevador.",
      },
    },
  },
};

/** Always stubbed, so no eval can submit a lead to the real site form. */
export const leadSent: ToolStub = {
  id: "lead-sent",
  tool: "register_lead",
  outcome: { response: { enviado: true, repetido: false } },
};

/** Stubs for a session: the given ones first, then the lead stub and the defaults. */
export function stubs(...first: ToolStub[]): ToolStub[] {
  const ids = new Set(first.map((stub) => stub.tool));
  const defaults = [leadSent, searchFound, propertyDetails].filter((stub) => !ids.has(stub.tool));
  return [...first, ...defaults];
}
