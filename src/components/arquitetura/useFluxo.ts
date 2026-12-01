// O modo fluxo do canvas: o estado (o redutor do fluxo.ts), o fluxo escolhido no desenho, a viagem do passo atual, o
// que acende e o relógio, que avança sozinho depois de `tempoNoPasso` (a não ser pausado, com o mouse sobre a barra,
// viajando ou no último passo). O teclado, com o modo fluxo aberto e sem diálogo ou busca por cima: o espaço pausa e
// continua (ou vê de novo, no fim), ← e → andam um passo. O Esc fica com o Canvas, na ordem dele.

import { useCallback, useEffect, useMemo, useReducer } from 'react'
import type { Desenho } from '../../lib/arquitetura/desenho'
import { tempoNoPasso } from '../../lib/arquitetura/fluxos'
import {
  acabou,
  acaoDaTecla,
  cartoesDoFluxo,
  destaqueDoFluxo,
  pousoDoPasso,
  reduzirFluxo,
  viagemDoPasso,
  type EstadoDoFluxo,
} from './fluxo'

/** A tecla é de um controle (um botão, um campo, um item de menu): o espaço nele aperta o próprio controle. */
const deControle = (alvo: EventTarget | null) =>
  alvo instanceof Element && alvo.closest('button, a[href], input, textarea, select, [contenteditable="true"], [role="menuitem"]') !== null

export function useFluxo(desenho: Desenho, inicial: EstadoDoFluxo | null, teclado: boolean) {
  const [guardado, despachar] = useReducer(reduzirFluxo, inicial)
  // O fluxo que sumiu do arquivo deixa de contar; o passo que passou do fim (o arquivo encolheu) fica no último.
  const fluxo = (guardado && desenho.fluxos.find((f) => f.chave === guardado.chave)) ?? null
  const total = fluxo?.passos.length ?? 0
  const estado = useMemo<EstadoDoFluxo | null>(() => {
    if (!guardado || !fluxo) return null
    return guardado.passo < total ? guardado : { ...guardado, passo: total - 1, viajando: false }
  }, [guardado, fluxo, total])

  const passo = estado?.passo ?? 0
  const cartoes = useMemo(() => (fluxo ? cartoesDoFluxo(desenho, fluxo) : null), [desenho, fluxo])
  const viagem = useMemo(() => (fluxo ? viagemDoPasso(desenho, fluxo, passo) : null), [desenho, fluxo, passo])
  const pouso = useMemo(() => (fluxo ? pousoDoPasso(desenho, fluxo, passo) : null), [desenho, fluxo, passo])
  const destaque = useMemo(
    () => (fluxo && estado && cartoes && viagem ? destaqueDoFluxo(cartoes, fluxo, estado, viagem) : null),
    [fluxo, estado, cartoes, viagem],
  )
  const fim = estado !== null && acabou(estado, total)
  const texto = fluxo?.passos[passo]?.texto ?? ''

  // O relógio do passo: com o cartão aceso, sem pausa e sem o mouse na barra, avança depois do tempo de ler o texto.
  const parado = !estado || estado.viajando || estado.pausado || estado.segurando || fim
  const chave = estado?.chave
  useEffect(() => {
    if (parado) return
    const espera = window.setTimeout(() => despachar({ tipo: 'avancar', total }), tempoNoPasso(texto))
    return () => window.clearTimeout(espera)
  }, [parado, chave, passo, texto, total])

  useEffect(() => {
    if (!teclado || !estado) return
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      // O espaço segurado não fica pausando e continuando; nem aperta junto o botão que tem o foco.
      if (e.key === ' ' && (e.repeat || deControle(e.target))) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]')) return
      const acao = acaoDaTecla(e.key, estado, total)
      if (!acao) return
      e.preventDefault()
      despachar(acao)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [teclado, estado, total])

  const ver = useCallback((chave: string) => {
    const escolhido = desenho.fluxos.find((f) => f.chave === chave)
    if (escolhido) despachar({ tipo: 'escolher', chave, total: escolhido.passos.length })
  }, [desenho])
  const chegar = useCallback(() => despachar({ tipo: 'chegar' }), [])

  return { estado, fluxo, total, texto, fim, viagem, pouso, destaque, despachar, ver, chegar }
}
