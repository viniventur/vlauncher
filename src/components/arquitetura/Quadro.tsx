// O mapa de um app dentro do mapa juntado de um subgrupo: a borda contínua (para não se confundir com as zonas
// tracejadas de dentro) e o título "nome · local" na faixa de cima.

import type { NodeProps } from '@xyflow/react'
import { FAIXA_DO_QUADRO } from '../../lib/arquitetura/desenho'
import { Alcas } from './Alcas'
import type { NoDoQuadro } from './elementos'

export function Quadro({ data }: NodeProps<NoDoQuadro>) {
  const { nome, local } = data.quadro
  return (
    <div className="quadro-arquitetura size-full rounded-3xl border border-linha">
      <p className="flex items-center gap-1.5 truncate px-6" style={{ height: FAIXA_DO_QUADRO }}>
        <span className="font-semibold">{nome}</span>
        <span className="text-texto-3">· {local}</span>
      </p>
      <Alcas />
    </div>
  )
}
