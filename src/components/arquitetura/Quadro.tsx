// O mapa de um app dentro do mapa juntado de um subgrupo: a borda contínua (para não se confundir com as zonas
// tracejadas de dentro) e, na faixa de cima, a capa pequena do app e "nome · local" (a worktree de onde o mapa
// vem). O app sem mapa fica com o quadro vazio, que diz isso no meio.

import type { NodeProps } from '@xyflow/react'
import { FAIXA_DO_QUADRO } from '../../lib/arquitetura/desenho'
import { acharApp, useConfig } from '../../lib/config'
import { Capa } from '../Capa'
import { Alcas } from './Alcas'
import type { NoDoQuadro } from './elementos'

export function Quadro({ data }: NodeProps<NoDoQuadro>) {
  const { appId, nome, local, vazio } = data.quadro
  const app = useConfig((s) => acharApp(s.config, appId)?.app)
  return (
    <div className="quadro-arquitetura flex size-full flex-col rounded-3xl border border-linha">
      <div className="flex shrink-0 items-center gap-2.5 px-6" style={{ height: FAIXA_DO_QUADRO }}>
        <Capa
          nome={nome}
          imagem={app?.imagem}
          ajuste={app?.ajuste}
          tamanho="pequena"
          className="size-6 shrink-0 rounded-[5px] [&>span]:text-[0.625rem]"
        />
        <p className="min-w-0 truncate">
          <span className="font-semibold">{nome}</span>
          <span className="text-texto-3"> · {local}</span>
        </p>
      </div>
      {vazio && (
        <p className="grid flex-1 place-items-center px-6 text-center text-apoio text-texto-2">{nome} ainda não tem mapa</p>
      )}
      <Alcas />
    </div>
  )
}
