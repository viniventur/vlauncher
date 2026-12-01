// Uma ligação do mapa: o caminho ortogonal de cantos redondos, a ponta (os marcadores do Grafo), os pontinhos que
// andam no sentido dela (na tracejada, anda o próprio traço) e o rótulo numa pílula no meio. O caminho fica
// registrado em caminhosDasSetas, para a bolinha do fluxo.

import { EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react'
import { useLayoutEffect } from 'react'
import { caminhosDasSetas } from './caminhos'
import type { ArestaDoMapa } from './elementos'

/** O id do marcador da ponta, definido uma vez no Grafo. */
export const PONTA = 'arquitetura-ponta'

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

  const tracejada = data?.seta.tracejada ?? false
  const rotulo = data?.seta.rotulo
  // Na seta reta e deitada, o rótulo vai logo acima do traço: entre dois cartões vizinhos, no meio dele, cobriria
  // a ponta. Na que dobra, ele fica no trecho de pé, sobre o traço.
  const deitada = Math.abs(sourceY - targetY) < 1
  return (
    <>
      <path d={caminho} className={`seta-traco${tracejada ? ' tracejada' : ''}`} markerEnd={`url(#${PONTA})`} />
      {!tracejada && <path d={caminho} className="seta-pontinhos" />}
      {rotulo && (
        <EdgeLabelRenderer>
          <span
            className="rotulo-da-seta absolute top-0 left-0 rounded-full border border-linha bg-elevada px-2 text-legenda whitespace-nowrap text-texto-2"
            style={{ transform: `translate(${rotuloX}px, ${rotuloY}px) translate(-50%, ${deitada ? 'calc(-100% - 5px)' : '-50%'})` }}
          >
            {rotulo}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
