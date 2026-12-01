// O que os cartões e as setas do canvas sabem além do desenho: o estado ao vivo, o cartão escolhido (o da gaveta)
// e as setas realçadas. O Canvas fornece; o Cartao, a Seta e o Grafo leem.

import { createContext, useContext } from 'react'
import type { Estados } from './cartoes'

export interface EstadoDoCanvas {
  /** O estado ao vivo de cada cartão, pela chave. */
  estados: Estados
  /** As setas acesas: alguma ponta rodando e nenhuma parada ou com falha. */
  acesas: Set<string>
  /** O cartão escolhido, com a gaveta aberta nele. */
  escolhido: string | null
  /** As setas realçadas (as do cartão sob o mouse ou, sem ele, as do escolhido); `null` é sem realce. */
  realcadas: Set<string> | null
  escolher(chave: string | null): void
  /** O mouse entrou num cartão (ou saiu dele, com `null`). */
  passar(chave: string | null): void
}

const NADA = new Set<string>()

export const ContextoDoCanvas = createContext<EstadoDoCanvas>({
  estados: {},
  acesas: NADA,
  escolhido: null,
  realcadas: null,
  escolher: () => undefined,
  passar: () => undefined,
})

export const useCanvas = () => useContext(ContextoDoCanvas)
