// O lugar dos rótulos das setas no mapa. A pílula de cada um cabe no vão entre as colunas, em até duas linhas (as
// medidas dela ficam no arquitetura.css), e o tamanho dela se estima pelo número de letras. Ela fica onde a Seta a
// põe: no meio do trecho de pé da seta que dobra, no meio da que desce ou sobe e, na seta reta e deitada, logo acima
// do traço. Quando duas pílulas se encostam, a segunda anda ao longo da própria seta (no trecho de pé, para cima ou
// para baixo; na deitada, dentro do vão) até o lugar livre mais perto; sem lugar na seta, fica onde está. Sem o DOM,
// para o teste: o elementos.ts passa à Seta o afastamento de cada rótulo, nos dados da aresta.

import type { Desenho } from '../../lib/arquitetura/desenho'
import { CARTAO, VAO, type Lado } from '../../lib/arquitetura/grade'

/** A largura máxima da pílula: o vão entre as colunas, com uma folga de 4 px de cada lado. */
export const LARGURA_DO_ROTULO = VAO.x - 8

/** Na seta reta e deitada, quantos pixels a pílula fica acima do traço. */
export const ACIMA_DO_TRACO = 5

/** O raio dos cantos da seta que dobra: o rótulo do trecho de pé não anda por cima da curva. */
export const RAIO_DA_SETA = 12

// As medidas da pílula no arquitetura.css: a fonte de 12 px na linha de 14 px, 6 px de cada lado e 3 px em cima e
// embaixo, mais a borda. Na serifa de 12 px, a letra tem de 5,5 a 7,5 px; a conta usa uma das mais largas.
const LINHA = 14
const POR_LETRA = 6.5
const ENCHIMENTO = { x: 2 * 6 + 2, y: 2 * 3 + 2 }

/** O espaço mínimo entre duas pílulas, e entre a pílula e o fim do trecho dela. */
const ESPACO = 4
// A conta com os meios pixels não deixa duas pílulas a ESPACO uma da outra se encostarem por um arredondamento.
const TOLERANCIA = 0.01

/** O tamanho estimado da pílula: numa linha, se cabe; senão, em duas, na largura do vão. */
export function tamanhoDoRotulo(texto: string): { largura: number; altura: number } {
  const largo = [...texto].length * POR_LETRA
  // Uma palavra sozinha não quebra: a que passa um pouco da linha usa o enchimento.
  const linhas = largo <= LARGURA_DO_ROTULO - ENCHIMENTO.x || !/\s/.test(texto.trim()) ? 1 : 2
  return { largura: Math.min(LARGURA_DO_ROTULO, largo + ENCHIMENTO.x), altura: linhas * LINHA + ENCHIMENTO.y }
}

/** Um rótulo no mapa: o centro da pílula onde a Seta a põe, o tamanho dela e até onde o centro anda ao longo da seta. */
export interface RotuloNoMapa {
  /** A chave da seta. */
  chave: string
  x: number
  y: number
  largura: number
  altura: number
  /** O eixo do trecho em que ele fica: `y` no trecho de pé (sobe e desce), `x` na seta deitada (anda pelo vão). */
  eixo: 'x' | 'y'
  /** Até onde o centro vai no eixo, com a pílula inteira no trecho. Sem lugar (o mínimo passa do máximo), não anda. */
  min: number
  max: number
}

interface Caixa {
  x: number
  y: number
  largura: number
  altura: number
}

/** Onde a seta encosta na caixa: o meio do lado (a alça). */
function alca(c: Caixa, lado: Lado): { x: number; y: number } {
  switch (lado) {
    case 'top':
      return { x: c.x + c.largura / 2, y: c.y }
    case 'right':
      return { x: c.x + c.largura, y: c.y + c.altura / 2 }
    case 'bottom':
      return { x: c.x + c.largura / 2, y: c.y + c.altura }
    case 'left':
      return { x: c.x, y: c.y + c.altura / 2 }
  }
}

// Até onde o centro de uma pílula de tamanho `tamanho` anda num trecho de `a` a `b`, com ela inteira dentro.
const faixa = (a: number, b: number, tamanho: number) => ({
  min: Math.min(a, b) + tamanho / 2 + ESPACO,
  max: Math.max(a, b) - tamanho / 2 - ESPACO,
})

/**
 * Os rótulos das setas do desenho, na ordem das setas, onde a Seta os põe: as pontas saem das caixas dos cartões e
 * dos quadros, pelos lados que o desenho deu, como as alças do React Flow.
 */
export function rotulosDoDesenho(desenho: Desenho): RotuloNoMapa[] {
  const caixas = new Map<string, Caixa>()
  for (const c of desenho.cartoes) caixas.set(c.chave, { x: c.x, y: c.y, ...CARTAO })
  for (const q of desenho.quadros) caixas.set(q.chave, q)
  const rotulos: RotuloNoMapa[] = []
  for (const seta of desenho.setas) {
    const de = caixas.get(seta.de)
    const para = caixas.get(seta.para)
    if (!seta.rotulo || !de || !para) continue
    const { largura, altura } = tamanhoDoRotulo(seta.rotulo)
    const s = alca(de, seta.saida)
    const t = alca(para, seta.entrada)
    const base = { chave: seta.chave, x: (s.x + t.x) / 2, y: (s.y + t.y) / 2, largura, altura }
    const deLado = seta.saida === 'left' || seta.saida === 'right'
    if (deLado && Math.abs(s.y - t.y) < 1) {
      // Reta e deitada: acima do traço, andando por ele.
      rotulos.push({ ...base, y: s.y - ACIMA_DO_TRACO - altura / 2, eixo: 'x', ...faixa(s.x, t.x, largura) })
    } else if (deLado) {
      // A que dobra: no meio do trecho de pé, entre as duas curvas.
      const [cima, baixo] = [Math.min(s.y, t.y), Math.max(s.y, t.y)]
      rotulos.push({ ...base, eixo: 'y', ...faixa(cima + RAIO_DA_SETA, baixo - RAIO_DA_SETA, altura) })
    } else {
      // A que desce ou sobe: no meio do traço.
      rotulos.push({ ...base, eixo: 'y', ...faixa(s.y, t.y, altura) })
    }
  }
  return rotulos
}

// A pílula com o centro em `centro` no eixo dela, pelo canto de cima e à esquerda.
function caixaEm(r: RotuloNoMapa, centro: number): Caixa {
  const x = r.eixo === 'x' ? centro : r.x
  const y = r.eixo === 'y' ? centro : r.y
  return { x: x - r.largura / 2, y: y - r.altura / 2, largura: r.largura, altura: r.altura }
}

// Duas pílulas a menos de ESPACO uma da outra, nos dois eixos.
const seEncostam = (a: Caixa, b: Caixa) =>
  a.x < b.x + b.largura + ESPACO - TOLERANCIA &&
  b.x < a.x + a.largura + ESPACO - TOLERANCIA &&
  a.y < b.y + b.altura + ESPACO - TOLERANCIA &&
  b.y < a.y + a.altura + ESPACO - TOLERANCIA

/**
 * O afastamento de cada rótulo que precisou andar, pela chave da seta, a somar ao lugar que a Seta dá a ele. Na
 * ordem das setas: o primeiro fica, e o que encosta num anterior vai para o lugar livre mais perto no trecho dele
 * (logo antes ou logo depois de uma das pílulas já postas; no empate, para cima ou para a esquerda). Sem lugar
 * livre no trecho, ele fica onde está.
 */
export function afastarRotulos(rotulos: RotuloNoMapa[]): Map<string, { x: number; y: number }> {
  const postas: Caixa[] = []
  const afastamentos = new Map<string, { x: number; y: number }>()
  for (const r of rotulos) {
    const inicio = r.eixo === 'x' ? r.x : r.y
    const livre = (centro: number) => postas.every((p) => !seEncostam(caixaEm(r, centro), p))
    let centro = inicio
    if (!livre(inicio)) {
      const metade = (r.eixo === 'x' ? r.largura : r.altura) / 2
      const [melhor] = postas
        .flatMap((p) => {
          const [comeco, tamanho] = r.eixo === 'x' ? [p.x, p.largura] : [p.y, p.altura]
          return [comeco - ESPACO - metade, comeco + tamanho + ESPACO + metade]
        })
        .filter((c) => c >= r.min && c <= r.max && livre(c))
        .sort((a, b) => Math.abs(a - inicio) - Math.abs(b - inicio) || a - b)
      if (melhor !== undefined) centro = melhor
    }
    if (centro !== inicio) afastamentos.set(r.chave, r.eixo === 'x' ? { x: centro - inicio, y: 0 } : { x: 0, y: centro - inicio })
    postas.push(caixaEm(r, centro))
  }
  return afastamentos
}
