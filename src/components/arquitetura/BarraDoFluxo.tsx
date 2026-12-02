// A barra do modo fluxo, embaixo e no meio do mapa, flutuando sobre ele (sem cobrir os botões de zoom do canto):
// "2 de 7 · o texto do passo", e os botões ◀, ⏸ ou ▶, ▶ e ✕. No fim, o do meio vira "Ver de novo". O mouse sobre a
// barra segura o passo (o tempo dele não conta); ao sair, o fluxo segue, se não estava pausado. O texto do passo é
// lido pelo leitor de tela quando muda. Ao sair do fluxo (o Esc, o ✕), o foco que estava na barra volta ao canvas.
// A barra não muda de tamanho de um passo para o outro: a largura e a altura (duas linhas de texto) são fixas, o
// contador tem a largura do maior número do fluxo e o botão do meio é sempre do mesmo tamanho (no fim, o ícone de
// repetir). Assim os botões ficam parados sob o mouse enquanto o fluxo anda.

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { acaoDoMeio, type AcaoDoFluxo, type EstadoDoFluxo } from './fluxo'

interface Props {
  /** O nome do fluxo, para o leitor de tela. */
  nome: string
  estado: EstadoDoFluxo
  total: number
  texto: string
  despachar(acao: AcaoDoFluxo): void
}

export function BarraDoFluxo({ nome, estado, total, texto, despachar }: Props) {
  const barra = useRef<HTMLElement>(null)
  // O foco vem para a barra ao entrar no fluxo: o espaço pausa (e não aperta de novo o botão que escolheu o fluxo),
  // e o Tab chega nos botões dela.
  useEffect(() => {
    barra.current?.focus({ preventScroll: true })
  }, [estado.chave])

  // Ao sair (antes de a barra deixar a página), o foco que estava nela, ou que já tinha caído no body, vai para a
  // section do canvas: o Esc e as teclas continuam lá. O foco num cartão fica onde está.
  useLayoutEffect(() => {
    const elemento = barra.current
    return () => {
      const foco = document.activeElement
      if (foco && foco !== document.body && !elemento?.contains(foco)) return
      elemento?.closest<HTMLElement>('.canvas-arquitetura')?.focus({ preventScroll: true })
    }
  }, [])

  const meio = acaoDoMeio(estado, total)
  const rotuloDoMeio = meio.tipo === 'pausar' ? 'Pausar' : meio.tipo === 'continuar' ? 'Continuar' : 'Ver de novo'
  // "10 de 12": dois algarismos de cada lado, mais o " de " e o ponto.
  const larguraDoContador = `${String(total).length * 2 + 5}ch`
  return (
    <section
      ref={barra}
      tabIndex={-1}
      aria-label={`Fluxo ${nome}`}
      className="barra-do-fluxo vidro vidro-opaco entra-baixo absolute bottom-4 left-1/2 z-10 flex h-[4.25rem] w-[min(46rem,calc(100%-18rem))] -translate-x-1/2 items-center gap-4 rounded-2xl border border-linha bg-elevada pr-2 pl-5 outline-none"
      onMouseEnter={() => despachar({ tipo: 'segurar' })}
      onMouseLeave={() => despachar({ tipo: 'soltar' })}
    >
      <p className="flex min-w-0 flex-1 items-baseline text-apoio" aria-live="polite" data-selecionavel>
        <span className="shrink-0 text-texto-3 tabular-nums" style={{ width: larguraDoContador }}>
          {Math.min(estado.passo, total - 1) + 1} de {total} ·
        </span>
        <span className="line-clamp-2 min-w-0">{texto}</span>
      </p>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          className="icone-botao pequeno"
          onClick={() => despachar({ tipo: 'anterior', total })}
          disabled={estado.passo <= 0}
          aria-label="Passo anterior"
          title="Passo anterior (←)"
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          className="icone-botao pequeno"
          onClick={() => despachar(meio)}
          aria-label={rotuloDoMeio}
          title={`${rotuloDoMeio} (espaço)`}
        >
          {meio.tipo === 'pausar' ? <Pause className="size-4" /> : meio.tipo === 'continuar' ? <Play className="size-4" /> : <RotateCcw className="size-4" />}
        </button>
        <button
          className="icone-botao pequeno"
          onClick={() => despachar({ tipo: 'proximo', total })}
          disabled={estado.passo >= total - 1}
          aria-label="Próximo passo"
          title="Próximo passo (→)"
        >
          <ChevronRight className="size-4" />
        </button>
        <span aria-hidden className="mx-1 h-5 w-px bg-linha" />
        <button className="icone-botao pequeno" onClick={() => despachar({ tipo: 'sair' })} aria-label="Sair do fluxo" title="Sair do fluxo (Esc)">
          <X className="size-4" />
        </button>
      </div>
    </section>
  )
}
