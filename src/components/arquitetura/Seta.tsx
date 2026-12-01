// Uma ligação do mapa: o caminho ortogonal de cantos redondos, a ponta (os marcadores do Grafo), os pontinhos que
// andam no sentido dela (na tracejada, anda o próprio traço) e o rótulo numa pílula no meio. Acesa (o ao vivo), o
// traço e os pontinhos vão para o destaque; com o realce de um cartão, as setas dele ficam mais fortes e as outras
// esmaecem. No modo fluxo, as setas do passo atual vão para o destaque e as outras esmaecem; a provisória (o passo
// sem caminho pelas setas) tem o tracejado dela. O caminho fica registrado em caminhosDasSetas, para a bolinha.

import { EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react'
import { useLayoutEffect } from 'react'
import { caminhosDasSetas } from './caminhos'
import { useCanvas } from './contexto'
import type { ArestaDoMapa } from './elementos'

/** Os ids dos marcadores da ponta, definidos uma vez no Grafo: o de sempre, o da seta realçada e o da acesa. */
export const PONTA = 'arquitetura-ponta'
export const PONTA_FORTE = 'arquitetura-ponta-forte'
export const PONTA_ACESA = 'arquitetura-ponta-acesa'

export function Seta({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<ArestaDoMapa>) {
  const [caminho, rotuloX, rotuloY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
    offset: 24,
  })

  useLayoutEffect(() => {
    caminhosDasSetas.set(id, caminho)
    return () => {
      caminhosDasSetas.delete(id)
    }
  }, [id, caminho])

  const { acesas, realcadas, fluxo } = useCanvas()
  const acesa = acesas.has(id)
  const doFluxo = fluxo?.setas.has(id) ?? false
  let realce = ''
  if (fluxo) realce = doFluxo ? 'do-fluxo' : 'esmaecida'
  else if (realcadas) realce = realcadas.has(id) ? 'realcada' : 'esmaecida'
  const ponta = acesa || doFluxo ? PONTA_ACESA : realce === 'realcada' ? PONTA_FORTE : PONTA

  const tracejada = data?.seta.tracejada ?? false
  const provisoria = data?.provisoria ?? false
  const rotulo = data?.seta.rotulo
  // Na seta reta e deitada, o rótulo vai logo acima do traço: entre dois cartões vizinhos, no meio dele, cobriria
  // a ponta. Na que dobra, ele fica no trecho de pé, sobre o traço.
  const deitada = Math.abs(sourceY - targetY) < 1
  return (
    <>
      <g className={`seta-arquitetura ${realce} ${acesa ? 'acesa' : ''}`}>
        <path d={caminho} className={`seta-traco${tracejada ? ' tracejada' : ''}${provisoria ? ' provisoria' : ''}`} markerEnd={`url(#${ponta})`} />
        {!tracejada && <path d={caminho} className="seta-pontinhos" />}
      </g>
      {rotulo && (
        <EdgeLabelRenderer>
          <span
            className={`rotulo-da-seta absolute top-0 left-0 rounded-full border border-linha bg-elevada px-2 text-legenda whitespace-nowrap text-texto-2 ${realce}`}
            style={{ transform: `translate(${rotuloX}px, ${rotuloY}px) translate(-50%, ${deitada ? 'calc(-100% - 5px)' : '-50%'})` }}
          >
            {rotulo}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
