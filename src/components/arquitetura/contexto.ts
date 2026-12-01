// O que os cartões e as setas do canvas sabem além do desenho: o estado ao vivo, o cartão escolhido (o da gaveta),
// as setas realçadas e o que o modo fluxo acende. O Canvas fornece; o Cartao, a Seta, o Grafo e a Gaveta leem.

import { createContext, useContext } from 'react'
import type { Estados } from './cartoes'
import type { DestaqueDoFluxo } from './fluxo'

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
})

export const useCanvas = () => useContext(ContextoDoCanvas)
