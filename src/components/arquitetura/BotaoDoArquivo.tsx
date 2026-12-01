// O botão que abre o docs/arquitetura.json do app no VS Code: no cabeçalho do canvas e no título de cada quadro.

import { FileCode } from 'lucide-react'
import { api } from '../../lib/api'
import { ARQUIVO_DO_MAPA } from '../../lib/arquitetura/formato'
import { avisarErro } from '../../lib/avisos'
import { caminhoNaPasta } from './cartoes'

interface Props {
  pasta: string
  /** O app, no rótulo: no subgrupo, cada quadro tem o seu botão. */
  nome?: string
  pequeno?: boolean
  /** Dentro de um quadro: o clique não arrasta o mapa. */
  noMapa?: boolean
}

export function BotaoDoArquivo({ pasta, nome, pequeno = false, noMapa = false }: Props) {
  // O arquivo do mapa é relativo, sem `..`: sempre dentro da pasta.
  const arquivo = caminhoNaPasta(pasta, ARQUIVO_DO_MAPA)!
  const qual = nome ? `o ${ARQUIVO_DO_MAPA} de ${nome}` : `o ${ARQUIVO_DO_MAPA}`
  return (
    <button
      className={`icone-botao ${pequeno ? 'pequeno' : ''} ${noMapa ? 'nodrag nopan pointer-events-auto' : ''}`}
      onClick={() => api.abrirVscode(arquivo).catch(avisarErro)}
      aria-label={nome ? `Abrir ${qual}` : 'Abrir o arquivo'}
      title={`Abrir ${qual} no VS Code`}
    >
      <FileCode className={pequeno ? 'size-4' : 'size-[1.15rem]'} />
    </button>
  )
}
