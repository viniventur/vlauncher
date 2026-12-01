// O que abre por cima, preso a um botão: menus e o seletor de onde rodar. Fecha com Esc, com um
// clique fora ou quando uma ação do conteúdo pede.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  gatilho: (abrir: () => void, aberto: boolean) => ReactNode
  children: (fechar: () => void) => ReactNode
  /** De que lado do gatilho o conteúdo se alinha. */
  lado?: 'esquerda' | 'direita'
  className?: string
  /**
   * O conteúdo vai para o fim da página, preso à tela embaixo do gatilho: para o botão dentro do mapa da arquitetura,
   * onde ele encolheria com o zoom e ficaria por baixo dos cartões. A roda (o mapa que se mexe) e a janela que muda
   * de tamanho o fecham.
   */
  solto?: boolean
}

export function Flutuante({ gatilho, children, lado = 'esquerda', className = '', solto = false }: Props) {
  const [aberto, setAberto] = useState(false)
  const [lugar, setLugar] = useState<CSSProperties>({})
  const raiz = useRef<HTMLDivElement>(null)
  const caixa = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aberto) return
    const dentro = (alvo: EventTarget | null) =>
      alvo instanceof Node && Boolean(raiz.current?.contains(alvo) || caixa.current?.contains(alvo))
    const fora = (e: PointerEvent) => {
      if (!dentro(e.target)) setAberto(false)
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setAberto(false)
        // Solto, o foco que estava no conteúdo volta ao gatilho, em vez de cair no corpo da página.
        if (solto && dentro(document.activeElement)) raiz.current?.querySelector<HTMLElement>('button')?.focus()
      }
    }
    const roda = (e: WheelEvent) => {
      if (!dentro(e.target)) setAberto(false)
    }
    const fechar = () => setAberto(false)
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', tecla, true)
    if (solto) {
      document.addEventListener('wheel', roda, { capture: true, passive: true })
      window.addEventListener('resize', fechar)
      // O conteúdo fica no fim da página, longe do gatilho na ordem do Tab: o foco vai para ele.
      caixa.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
    }
    return () => {
      document.removeEventListener('pointerdown', fora)
      document.removeEventListener('keydown', tecla, true)
      document.removeEventListener('wheel', roda, { capture: true })
      window.removeEventListener('resize', fechar)
    }
  }, [aberto, solto])

  // Solto, o lugar na tela, embaixo do gatilho: medido antes de pintar, sem o conteúdo piscar em outro lugar.
  useLayoutEffect(() => {
    const r = aberto && solto ? raiz.current?.getBoundingClientRect() : undefined
    if (r) setLugar({ top: r.bottom + 8, ...(lado === 'direita' ? { right: window.innerWidth - r.right } : { left: r.left }) })
  }, [aberto, solto, lado])

  const alternar = () => setAberto((a) => !a)
  const fechar = () => setAberto(false)
  const caixaDe = `vidro vidro-opaco entra-baixo rounded-lg border border-linha bg-elevada ${className}`

  return (
    <div ref={raiz} className="relative">
      {gatilho(alternar, aberto)}
      {aberto && !solto && (
        <div className={`${caixaDe} absolute top-full z-40 mt-2 ${lado === 'direita' ? 'right-0' : 'left-0'}`}>{children(fechar)}</div>
      )}
      {aberto &&
        solto &&
        createPortal(
          <div ref={caixa} className={`${caixaDe} fixed z-50`} style={lugar}>
            {children(fechar)}
          </div>,
          document.body,
        )}
    </div>
  )
}

export interface ItemDeMenu {
  rotulo: string
  icone?: ReactNode
  /** Um complemento à direita, em código (o comando que o item roda, por exemplo). */
  detalhe?: string
  acao: () => void
  perigo?: boolean
}

interface PropsMenu {
  itens: (ItemDeMenu | null)[]
  gatilho: (abrir: () => void, aberto: boolean) => ReactNode
  /** A pergunta em cima das opções. */
  titulo?: string
  lado?: 'esquerda' | 'direita'
  /** Classes a mais na caixa do menu (a largura, por exemplo). */
  className?: string
  /** Preso à tela, fora do lugar do gatilho (veja o `Flutuante`). */
  solto?: boolean
}

export function Menu({ itens, gatilho, titulo, lado = 'direita', className = '', solto = false }: PropsMenu) {
  return (
    <Flutuante gatilho={gatilho} lado={lado} solto={solto} className={`min-w-56 py-1.5 ${className}`}>
      {(fechar) => (
        <ul role="menu" aria-label={titulo}>
          {titulo && (
            <li role="none" className="secao px-3.5 pt-1 pb-1.5">
              {titulo}
            </li>
          )}
          {itens.map((item, i) =>
            item ? (
              // O rótulo pode repetir (dois fluxos com o mesmo nome): a posição entra na chave.
              <li key={`${i}:${item.rotulo}`} role="none">
                <button
                  role="menuitem"
                  onClick={() => {
                    fechar()
                    item.acao()
                  }}
                  className={`flex w-full items-center gap-3 px-3.5 py-2 text-left text-apoio transition-colors hover:bg-[color-mix(in_oklch,var(--texto)_8%,transparent)] ${item.perigo ? 'text-erro' : 'text-texto'}`}
                >
                  <span className="grid w-4 place-items-center text-texto-3 [&>svg]:size-4">{item.icone}</span>
                  {item.rotulo}
                  {item.detalhe && <span className="ml-auto pl-6 font-mono text-codigo whitespace-nowrap text-texto-3">{item.detalhe}</span>}
                </button>
              </li>
            ) : (
              <li key={`separador-${i}`} aria-hidden="true" className="my-1.5 border-t border-linha" />
            ),
          )}
        </ul>
      )}
    </Flutuante>
  )
}
