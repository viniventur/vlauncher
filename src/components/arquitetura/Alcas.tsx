// As alças invisíveis de um cartão ou de um quadro: uma de saída e uma de chegada em cada lado. A seta escolhe
// pelo id (`s-right`, `t-left`...) o lado que o desenho deu a ela.

import { Handle, Position } from '@xyflow/react'
import { Fragment } from 'react'

const LADOS = [Position.Top, Position.Right, Position.Bottom, Position.Left]

export function Alcas() {
  return LADOS.map((lado) => (
    <Fragment key={lado}>
      <Handle id={`s-${lado}`} type="source" position={lado} isConnectable={false} className="alca" />
      <Handle id={`t-${lado}`} type="target" position={lado} isConnectable={false} className="alca" />
    </Fragment>
  ))
}
