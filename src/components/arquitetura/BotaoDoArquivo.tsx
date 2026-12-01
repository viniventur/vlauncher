// O botão que abre o docs/arquitetura.json do app no VS Code: no cabeçalho do canvas e no título de cada quadro.

import { FileCode } from 'lucide-react'
import { api } from '../../lib/api'
import { ARQUIVO_DO_MAPA } from '../../lib/arquitetura/formato'
import { avisarErro } from '../../lib/avisos'
import { caminhoNaPasta } from './cartoes'

/** `noMapa`: dentro de um quadro, o clique não arrasta o mapa. */
export function BotaoDoArquivo({ pasta, pequeno = false, noMapa = false }: { pasta: string; pequeno?: boolean; noMapa?: boolean }) {
  const arquivo = caminhoNaPasta(pasta, ARQUIVO_DO_MAPA)
  return (
    <button
      className={`icone-botao ${pequeno ? 'pequeno' : ''} ${noMapa ? 'nodrag nopan pointer-events-auto' : ''}`}
      onClick={() => api.abrirVscode(arquivo).catch(avisarErro)}
      aria-label="Abrir o arquivo"
      title={`Abrir o ${ARQUIVO_DO_MAPA} no VS Code`}
    >
      <FileCode className={pequeno ? 'size-4' : 'size-[1.15rem]'} />
    </button>
  )
}
