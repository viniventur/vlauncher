// Onde um grupo de componentes roda (o aparelho, o servidor, os serviços de fora): o contorno tracejado em volta
// deles e a pílula do nome na borda de cima.

import type { NodeProps } from '@xyflow/react'
import { createElement } from 'react'
import { iconeDe } from '../../lib/arquitetura/icones'
import type { NoDaZona } from './elementos'

export function Zona({ data }: NodeProps<NoDaZona>) {
  const { zona } = data.zona
  return (
    <div className="zona-arquitetura relative size-full rounded-2xl">
      <span className="absolute -top-3.5 left-5 inline-flex h-7 max-w-[calc(100%-2.5rem)] items-center gap-1.5 rounded-full bg-texto px-3 text-legenda font-semibold text-fundo">
        {zona.icone !== undefined && createElement(iconeDe(zona.icone), { className: 'size-3.5', strokeWidth: 2 })}
        <span className="truncate">{zona.nome}</span>
      </span>
    </div>
  )
}
