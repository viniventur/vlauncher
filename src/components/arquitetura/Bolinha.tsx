// A bolinha do modo fluxo: a requisição andando pelas setas. Fica no ViewportPortal do React Flow (nas coordenadas do
// mapa), posicionada pelo offset-path no caminho que a Seta registrou em caminhosDasSetas. Na viagem até um passo,
// cada trecho anima o offset-distance em VIAGEM_POR_TRECHO_MS, um depois do outro, do fim para o começo quando é a
// resposta voltando; no trecho sem seta (do quadro de um app para um cartão dele), ela pula. Ao chegar, avisa o
// Canvas. Parada, fica no pouso do passo. Pausada, a viagem para onde está. Sem animação (prefers-reduced-motion),
// não viaja: chega na hora. Com o mapa afastado (o subgrupo inteiro na tela), ela não fica menor que uns 9 px.

import { ViewportPortal, useStore } from '@xyflow/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { VIAGEM_POR_TRECHO_MS } from '../../lib/arquitetura/fluxos'
import { caminhosDasSetas } from './caminhos'
import type { Pouso, TrechoDaViagem } from './fluxo'

export interface PropsDaBolinha {
  /** A chave do fluxo: outro fluxo para a viagem em curso. */
  fluxo: string
  passo: number
  viajando: boolean
  pausado: boolean
  trechos: TrechoDaViagem[]
  pouso: Pouso
  chegar(): void
}

const semAnimacao = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const umQuadro = () => new Promise((resolver) => requestAnimationFrame(resolver))

/** Quantos quadros esperar pelo caminho de uma seta que acabou de entrar no mapa (a provisória, ao abrir o canvas). */
const QUADROS_DE_ESPERA = 30

/** O menor tamanho da bolinha na tela, como fração do tamanho dela no mapa (12 px): abaixo disso, ela cresce. */
const MENOR_NA_TELA = 0.75

export function Bolinha({ fluxo, passo, viajando, pausado, trechos, pouso, chegar }: PropsDaBolinha) {
  // O elemento chega depois do primeiro desenho: o ViewportPortal espera o React Flow ter a camada dele.
  const [elemento, guardarElemento] = useState<HTMLDivElement | null>(null)
  const animacao = useRef<Animation | null>(null)
  // O que pode mudar sem recomeçar a viagem (o arquivo que recarrega, a pausa): lido na hora de usar.
  const atual = useRef({ trechos, pouso, chegar, pausado })
  useLayoutEffect(() => {
    atual.current = { trechos, pouso, chegar, pausado }
  })

  const zoom = useStore((s) => s.transform[2])

  useLayoutEffect(() => {
    if (!elemento) return
    let cancelada = false

    const por = (caminho: string, distancia: string) => {
      elemento.style.offsetPath = `path("${caminho}")`
      elemento.style.offsetDistance = distancia
      elemento.dataset.posta = ''
    }
    /** A ponta de seta do pouso que já está na tela. */
    const pontaNaTela = () => {
      for (const { seta, distancia } of atual.current.pouso.pontas) {
        const caminho = caminhosDasSetas.get(seta)
        if (caminho !== undefined) return { caminho, distancia }
      }
      return null
    }
    /** O caminho de uma seta, esperando alguns quadros se ela ainda não está na tela; `null` se não aparecer. */
    const caminhoDa = async (seta: string) => {
      for (let i = 0; i < QUADROS_DE_ESPERA && !cancelada; i++) {
        const caminho = caminhosDasSetas.get(seta)
        if (caminho !== undefined) return caminho
        await umQuadro()
      }
      return null
    }

    // Parada no passo: na ponta de seta do pouso ou, enquanto nenhuma está na tela (as setas ainda chegando, ao abrir),
    // no cartão, até alguma aparecer.
    const pousar = async () => {
      const { ponto } = atual.current.pouso
      const ponta = pontaNaTela()
      if (ponta) return por(ponta.caminho, ponta.distancia)
      por(`M ${ponto.x} ${ponto.y}`, '0%')
      for (let i = 0; i < QUADROS_DE_ESPERA && !cancelada; i++) {
        await umQuadro()
        const depois = pontaNaTela()
        if (depois && !cancelada) return por(depois.caminho, depois.distancia)
      }
    }

    const viajar = async () => {
      for (const trecho of atual.current.trechos) {
        // Sem seta (de dentro do quadro de um app), a bolinha pula para o trecho seguinte.
        if (trecho.seta === null) continue
        const caminho = await caminhoDa(trecho.seta)
        if (cancelada) return
        if (caminho === null) continue
        const [de, ate] = trecho.volta ? ['100%', '0%'] : ['0%', '100%']
        // O estilo já fica no fim: quando a animação acaba (ou é cancelada), a bolinha continua lá.
        por(caminho, ate)
        const andando = elemento.animate([{ offsetDistance: de }, { offsetDistance: ate }], {
          duration: VIAGEM_POR_TRECHO_MS,
          easing: 'cubic-bezier(0.45, 0, 0.55, 1)',
        })
        animacao.current = andando
        if (atual.current.pausado) andando.pause()
        try {
          await andando.finished
        } catch {
          return // cancelada: outro passo, outro fluxo ou o fim do modo fluxo
        }
        // Cancelada depois de terminar: a ref já pode ser a animação da viagem seguinte.
        if (cancelada) return
        animacao.current = null
      }
      if (!cancelada) atual.current.chegar()
    }

    if (!viajando) void pousar()
    else if (semAnimacao()) {
      void pousar()
      atual.current.chegar()
    } else void viajar()

    return () => {
      cancelada = true
      animacao.current?.cancel()
      animacao.current = null
    }
  }, [elemento, fluxo, passo, viajando])

  // A pausa segura a viagem onde ela está; continuar a retoma dali.
  useEffect(() => {
    const andando = animacao.current
    if (!andando) return
    if (pausado) andando.pause()
    else if (andando.playState === 'paused') andando.play()
  }, [pausado])

  // O caminho e a distância ficam com os efeitos, no estilo do elemento; o React só cuida da escala. No `transform`,
  // que vale depois do offset-path: a propriedade `scale` valeria antes e levaria a bolinha para longe da seta.
  const escala = `scale(${Math.max(1, MENOR_NA_TELA / zoom)})`
  return (
    <ViewportPortal>
      <div ref={guardarElemento} className="bolinha-do-fluxo" style={{ transform: escala }} aria-hidden="true" />
    </ViewportPortal>
  )
}
