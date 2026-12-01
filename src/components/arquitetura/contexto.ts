// O que os cartões e as setas do canvas sabem além do desenho: o estado ao vivo, o cartão escolhido (o da gaveta),
// as setas realçadas, o que o modo fluxo acende e o que os botões do Claude Code e do arquivo precisam. O Canvas
// fornece; o Cartao, a Seta, o Grafo, a Gaveta, o Quadro e os botões leem.

import { createContext, useContext } from 'react'
import type { Estados } from './cartoes'
import type { DestaqueDoFluxo } from './fluxo'

/** O que os botões de um app no canvas precisam saber dele. */
export interface AppNoCanvas {
  /** A pasta de onde vem o mapa (a mesma da leitura): onde o Claude Code e o VS Code abrem. */
  pasta: string
  /** A pasta não tem o docs/arquitetura.json: o quadro vazio pode gerá-lo. */
  ausente: boolean
  /** Os arquivos de infraestrutura que mudaram depois do mapa, para o pedido de atualizar. */
  mudaram: string[]
}

export interface EstadoDoCanvas {
  /** O estado ao vivo de cada cartão, pela chave. */
  estados: Estados
  /** As setas acesas: alguma ponta rodando e nenhuma parada ou com falha. */
  acesas: Set<string>
  /** O cartão escolhido, com a gaveta aberta nele. */
  escolhido: string | null
  /** As setas realçadas (as do cartão sob o mouse ou, sem ele, as do escolhido); `null` é sem realce. */
  realcadas: Set<string> | null
  /** O que o modo fluxo acende; `null` fora dele. Com ele, o realce do mouse fica desligado. */
  fluxo: DestaqueDoFluxo | null
  escolher(chave: string | null): void
  /** O mouse entrou num cartão (ou saiu dele, com `null`). */
  passar(chave: string | null): void
  /** Entra no modo fluxo naquele fluxo (o ▶ da gaveta). */
  verFluxo(chave: string): void
  /** Cada app aberto, pelo id. */
  porApp: Record<string, AppNoCanvas>
  /** O caminho do `vl`, perguntado ao núcleo uma vez por canvas: o fim de cada pedido ao Claude Code. */
  caminhoDoVl(): Promise<string | null>
}

const NADA = new Set<string>()

export const ContextoDoCanvas = createContext<EstadoDoCanvas>({
  estados: {},
  acesas: NADA,
  escolhido: null,
  realcadas: null,
  fluxo: null,
  escolher: () => undefined,
  passar: () => undefined,
  verFluxo: () => undefined,
  porApp: {},
  caminhoDoVl: async () => null,
})

export const useCanvas = () => useContext(ContextoDoCanvas)
