// O canvas da arquitetura, montado só quando aberto: o código dele, com o React Flow, vem num pedaço à parte, na
// primeira vez. Enquanto ele chega, o véu do fundo do canvas. Ao fechar, o foco volta ao botão que o abriu, se ele
// ainda estiver na página.

import { lazy, Suspense, useEffect } from 'react'
import { useUi } from '../lib/ui'

const Canvas = lazy(() => import('./arquitetura/Canvas'))

// Quem tinha o foco quando o canvas abriu. Guardado na hora do pedido, antes de o React desenhar: logo depois, o que
// fica atrás do canvas fica inerte e perde o foco.
let quemAbriu: Element | null = null
useUi.subscribe((s, antes) => {
  if (s.arquitetura && !antes.arquitetura) quemAbriu = document.activeElement
})

export function Arquitetura() {
  const alvo = useUi((s) => s.arquitetura)
  const aberto = alvo !== null

  useEffect(() => {
    if (!aberto) return
    // Ao fechar: o efeito roda depois que o fundo deixou de ser inerte.
    return () => {
      const botao = quemAbriu
      quemAbriu = null
      if (botao instanceof HTMLElement && botao !== document.body && botao.isConnected) botao.focus({ preventScroll: true })
    }
  }, [aberto])

  if (!alvo) return null
  return (
    <Suspense fallback={<div className="fixed inset-0 z-40 bg-fundo" />}>
      <Canvas alvo={alvo} />
    </Suspense>
  )
}
