// Os caminhos dos fluxos: entre um passo e o seguinte, a requisição anda pelo caminho mais curto das
// ligações. Módulo puro e independente: recebe arestas genéricas (strings opacas) e não conhece o mapa.

export interface Aresta {
  chave: string
  de: string
  para: string
}

export interface Trecho {
  aresta: string
  de: string
  para: string
  /** O trecho anda contra a aresta: do `para` dela ao `de`. */
  volta: boolean
}

/** Quanto dura a viagem da requisição em cada trecho, em ms. */
export const VIAGEM_POR_TRECHO_MS = 500

const PISO_DO_PASSO_MS = 2500
const BASE_DO_PASSO_MS = 1500
const MS_POR_CARACTERE = 45

/** Quanto o fluxo fica num passo, para dar tempo de ler o texto, em ms. */
export function tempoNoPasso(texto: string): number {
  return Math.max(PISO_DO_PASSO_MS, BASE_DO_PASSO_MS + MS_POR_CARACTERE * texto.length)
}

/**
 * O caminho mais curto entre dois componentes, andando as arestas nos dois sentidos (busca em largura).
 * Os vizinhos de um nó vêm na ordem das arestas, então o empate vai pela ordem do arquivo.
 * `[]` quando é o mesmo componente; `null` quando não há caminho.
 */
export function caminho(arestas: Aresta[], de: string, para: string): Trecho[] | null {
  if (de === para) return []

  const veio = new Map<string, Trecho>()
  const visitados = new Set([de])
  const fila = [de]

  for (let i = 0; i < fila.length; i++) {
    const no = fila[i]
    for (const aresta of arestas) {
      let trecho: Trecho
      if (aresta.de === no) trecho = { aresta: aresta.chave, de: aresta.de, para: aresta.para, volta: false }
      else if (aresta.para === no) trecho = { aresta: aresta.chave, de: aresta.para, para: aresta.de, volta: true }
      else continue

      if (visitados.has(trecho.para)) continue
      visitados.add(trecho.para)
      veio.set(trecho.para, trecho)
      if (trecho.para === para) return remontar(veio, de, para)
      fila.push(trecho.para)
    }
  }
  return null
}

function remontar(veio: Map<string, Trecho>, de: string, para: string): Trecho[] {
  const trechos: Trecho[] = []
  for (let no = para; no !== de; ) {
    const trecho = veio.get(no)!
    trechos.unshift(trecho)
    no = trecho.de
  }
  return trechos
}
