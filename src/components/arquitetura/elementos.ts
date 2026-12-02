// Os nós e as arestas do React Flow a partir do desenho (src/lib/arquitetura/desenho.ts). Tudo fica onde o
// desenho põe: ninguém arrasta, seleciona nem liga nada. O cartão recebe o foco do Tab (o Enter abre a gaveta dele).

import type { Edge, Node } from '@xyflow/react'
import type { CartaoDesenhado, Desenho, QuadroDesenhado, SetaDesenhada, ZonaDesenhada } from '../../lib/arquitetura/desenho'
import { CARTAO } from '../../lib/arquitetura/grade'
import { afastarRotulos, rotulosDoDesenho } from './rotulos'

export type NoDoCartao = Node<{ cartao: CartaoDesenhado }, 'cartao'>
export type NoDaZona = Node<{ zona: ZonaDesenhada }, 'zona'>
export type NoDoQuadro = Node<{ quadro: QuadroDesenhado }, 'quadro'>
export type NoDoMapa = NoDoCartao | NoDaZona | NoDoQuadro
/**
 * Uma seta do desenho ou, no modo fluxo, a provisória de um passo sem caminho pelas setas. O afastamento é o quanto
 * o rótulo anda ao longo dela para não encostar no de outra (o rotulos.ts).
 */
export type ArestaDoMapa = Edge<{ seta: SetaDesenhada; provisoria?: boolean; afastamento?: { x: number; y: number } }, 'seta'>

/**
 * A camada de cada coisa: o quadro embaixo, depois a zona e o cartão em cima. A seta fica na camada da zona e,
 * como as arestas vêm antes dos nós, por baixo dela: passa sobre o quadro e sob a pílula da zona e os cartões. O
 * rótulo da seta fica por cima de tudo (a bolinha do fluxo, que anda por ele, ainda mais acima).
 */
export const CAMADA = { quadro: 0, zona: 1, seta: 1, cartao: 2, rotulo: 3 } as const

const PARADO = { draggable: false, selectable: false, connectable: false, focusable: false, deletable: false } as const

export function elementosDoDesenho(desenho: Desenho): { nos: NoDoMapa[]; arestas: ArestaDoMapa[] } {
  const quadros = desenho.quadros.map(
    (quadro): NoDoQuadro => ({
      id: quadro.chave,
      type: 'quadro',
      position: { x: quadro.x, y: quadro.y },
      width: quadro.largura,
      height: quadro.altura,
      zIndex: CAMADA.quadro,
      data: { quadro },
      ...PARADO,
    }),
  )
  const zonas = desenho.zonas.map(
    (zona): NoDaZona => ({
      id: zona.chave,
      type: 'zona',
      position: { x: zona.x, y: zona.y },
      width: zona.largura,
      height: zona.altura,
      zIndex: CAMADA.zona,
      data: { zona },
      ...PARADO,
    }),
  )
  const cartoes = desenho.cartoes.map(
    (cartao): NoDoCartao => ({
      id: cartao.chave,
      type: 'cartao',
      position: { x: cartao.x, y: cartao.y },
      width: CARTAO.largura,
      height: CARTAO.altura,
      zIndex: CAMADA.cartao,
      data: { cartao },
      ...PARADO,
      focusable: true,
      ariaRole: 'button',
      ariaLabel: cartao.componente.nome,
      domAttributes: { 'aria-roledescription': 'componente' },
    }),
  )
  const afastamentos = afastarRotulos(rotulosDoDesenho(desenho))
  const arestas = desenho.setas.map((seta) => arestaDaSeta(seta, false, afastamentos.get(seta.chave)))
  return { nos: [...quadros, ...zonas, ...cartoes], arestas }
}

/** A aresta de uma seta, saindo e chegando pelas alças dos lados que o desenho deu, com o afastamento do rótulo. */
export function arestaDaSeta(seta: SetaDesenhada, provisoria = false, afastamento?: { x: number; y: number }): ArestaDoMapa {
  return {
    id: seta.chave,
    type: 'seta',
    source: seta.de,
    target: seta.para,
    sourceHandle: `s-${seta.saida}`,
    targetHandle: `t-${seta.entrada}`,
    zIndex: CAMADA.seta,
    data: { seta, ...(provisoria && { provisoria }), ...(afastamento && { afastamento }) },
    selectable: false,
    focusable: false,
    deletable: false,
    reconnectable: false,
  }
}

/** O conjunto das chaves dos nós, em qualquer ordem: quando ele muda, o canvas enquadra o mapa de novo. */
export const chavesDosNos = (nos: { id: string }[]) =>
  nos
    .map((n) => n.id)
    .sort()
    .join('\n')
