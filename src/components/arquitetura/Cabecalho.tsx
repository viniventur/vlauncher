// O cabeçalho do canvas: a capa (ou o mosaico do subgrupo), o nome e onde, o resumo e de quando é o mapa. À
// direita, as ações (o menu Fluxos e, no app sozinho, o Atualizar com o Claude Code e o abrir o arquivo) e o fechar.

import { X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { haQuanto } from '../../lib/texto'
import { useUi } from '../../lib/ui'

interface Props {
  capa: ReactNode
  nome: string
  local?: string
  /** O resumo do mapa, ou os apps do subgrupo. */
  linha?: string
  arquivo: string
  /** A data do mapa, em milissegundos: a do último commit dele ou, antes do commit, a do arquivo (o dataDoMapa). */
  modificado: number | null
  /** O que vem antes do fechar: o menu Fluxos e os botões do mapa. */
  acoes?: ReactNode
}

export function Cabecalho({ capa, nome, local, linha, arquivo, modificado, acoes }: Props) {
  const abrirArquitetura = useUi((s) => s.abrirArquitetura)
  const agora = useAgora()
  return (
    <header className="flex items-center gap-5 border-b border-linha px-8 py-5">
      <div className="w-24 shrink-0 self-start">{capa}</div>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-subtitulo">
          {nome}
          {local && <span className="font-normal text-texto-3"> · {local}</span>}
        </h2>
        {linha && <p className="mt-0.5 truncate text-apoio text-texto-2" title={linha}>{linha}</p>}
        <p className="mt-1 truncate text-legenda text-texto-3">
          {arquivo}
          {modificado !== null && ` · atualizado ${haQuanto(modificado / 1000, agora)}`}
        </p>
      </div>
      <div className="-mr-3 flex shrink-0 items-center gap-2 self-start">
        {acoes}
        <button className="icone-botao" onClick={() => abrirArquitetura(null)} aria-label="Fechar a arquitetura" title="Fechar (Esc)">
          <X className="size-5" />
        </button>
      </div>
    </header>
  )
}

/** Agora, em segundos, de 30 em 30 s: o "atualizado há" não fica parado com o canvas aberto. */
function useAgora() {
  const [agora, setAgora] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(Date.now() / 1000), 30_000)
    return () => window.clearInterval(relogio)
  }, [])
  return agora
}
