// Um componente do mapa: o ícone num ladrilho de tinta, o nome na serifa e o papel embaixo. O cartão que é o
// mapa de outro repositório fica tracejado, com "↗ em <repositório>", que abre o mapa daquele app.

import type { NodeProps } from '@xyflow/react'
import { ArrowUpRight } from 'lucide-react'
import { createElement, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { iconeDe } from '../../lib/arquitetura/icones'
import { useUi } from '../../lib/ui'
import { Alcas } from './Alcas'
import type { NoDoCartao } from './elementos'

export function Cartao({ data }: NodeProps<NoDoCartao>) {
  const { componente, referencia } = data.cartao
  const abrirArquitetura = useUi((s) => s.abrirArquitetura)
  const nome = useRef<HTMLParagraphElement>(null)
  // O nome comprido ganha a segunda linha, e o papel fica com uma: os dois cabem nos 96 px do cartão.
  const nomeEmDuas = useQuebrou(nome)

  return (
    <div className={`cartao-arquitetura flex size-full items-center gap-3.5 rounded-xl border bg-elevada py-3 pr-4 pl-3.5 ${referencia ? 'referencia border-dashed' : 'border-linha'}`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-texto text-fundo">
        {createElement(iconeDe(componente.icone), { className: 'size-5', strokeWidth: 1.75 })}
      </span>
      <div className="min-w-0 flex-1">
        <p ref={nome} className={`leading-snug font-semibold ${referencia ? 'truncate' : 'line-clamp-2'}`} title={componente.nome}>
          {componente.nome}
        </p>
        {referencia &&
          (referencia.appId ? (
            <button
              className="nodrag nopan pointer-events-auto -mx-1 inline-flex max-w-full items-center gap-0.5 rounded px-1 text-legenda font-semibold text-texto-2 underline decoration-[color-mix(in_oklch,var(--texto)_30%,transparent)] underline-offset-[0.2em] hover:text-texto hover:decoration-current"
              onClick={() => abrirArquitetura({ tipo: 'app', id: referencia.appId! })}
              title={`Abrir o mapa de ${referencia.repositorio}`}
            >
              <ArrowUpRight className="size-3.5" />
              <span className="truncate">em {referencia.repositorio}</span>
            </button>
          ) : (
            <p className="flex items-center gap-0.5 text-legenda font-semibold text-texto-2">
              <ArrowUpRight className="size-3.5" />
              <span className="truncate">em {referencia.repositorio}</span>
            </p>
          ))}
        {componente.papel && (
          <p className={`text-legenda text-texto-2 ${referencia || nomeEmDuas ? 'truncate' : 'line-clamp-2'}`} title={componente.papel}>
            {componente.papel}
          </p>
        )}
      </div>
      <Alcas />
    </div>
  )
}

/** O texto quebrou em mais de uma linha. Mede de novo quando o tamanho dele muda (a fonte da marca que chega depois). */
function useQuebrou(ref: RefObject<HTMLElement | null>) {
  const [quebrou, setQuebrou] = useState(false)
  useLayoutEffect(() => {
    const elemento = ref.current
    if (!elemento) return
    const medir = () => setQuebrou(elemento.offsetHeight > Number.parseFloat(getComputedStyle(elemento).lineHeight) * 1.5)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [ref])
  return quebrou
}
