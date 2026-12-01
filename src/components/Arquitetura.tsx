// O canvas da arquitetura, montado só quando aberto: o código dele, com o React Flow, vem num pedaço à parte, na
// primeira vez. Enquanto ele chega, o véu do fundo do canvas.

import { lazy, Suspense } from 'react'
import { useUi } from '../lib/ui'

const Canvas = lazy(() => import('./arquitetura/Canvas'))

export function Arquitetura() {
  const alvo = useUi((s) => s.arquitetura)
  if (!alvo) return null
  return (
    <Suspense fallback={<div className="fixed inset-0 z-40 bg-fundo" />}>
      <Canvas alvo={alvo} />
    </Suspense>
  )
}
