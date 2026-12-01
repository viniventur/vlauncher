// A faixa de avisos do canvas, logo abaixo do cabeçalho: uma linha por aviso (o arquivo que não abre, os problemas do
// mapa, o mapa velho e o Docker fora do ar), o ícone à esquerda e as ações à direita. Tinta e papel, sem o ciano, que
// fica para o que roda e para o fluxo. Some quando não há nada. O que diz cada linha vem do avisosDaFaixa.

import { ChevronDown, FileWarning, History, TriangleAlert, Unplug, X } from 'lucide-react'
import { useReducer, useState, type ReactNode } from 'react'
import type { Desenho } from '../../lib/arquitetura/desenho'
import type { Problema } from '../../lib/arquitetura/formato'
import { avisosDaFaixa, rotuloDosProblemas, textoDoMapaVelho, type AppNaFaixa, type AvisoDaFaixa } from './avisosDoMapa'
import { BotaoDoClaude } from './BotaoDoClaude'

// Os avisos de mapa velho dispensados no ×, até o launcher reabrir (a pasta e o commit da base).
const dispensados = new Set<string>()

interface Props {
  apps: AppNaFaixa[]
  desenho: Desenho
  juntar: boolean
  dockerFora: boolean
}

export function Faixa({ apps, desenho, juntar, dockerFora }: Props) {
  // O × muda o conjunto do módulo; isto desenha a faixa de novo.
  const [, dispensou] = useReducer((n: number) => n + 1, 0)
  const avisos = avisosDaFaixa(apps, desenho, { juntar, dockerFora, dispensados })
  if (avisos.length === 0) return null
  return (
    <section aria-label="Avisos do mapa" className="faixa-do-mapa shrink-0 divide-y divide-linha border-b border-linha">
      {avisos.map((aviso) => (
        <Aviso
          key={aviso.chave}
          aviso={aviso}
          dispensar={(chave) => {
            dispensados.add(chave)
            dispensou()
          }}
        />
      ))}
    </section>
  )
}

const CORRIGIR = 'Corrigir com o Claude Code'

function Aviso({ aviso, dispensar }: { aviso: AvisoDaFaixa; dispensar(chave: string): void }) {
  const [aberta, abrir] = useState(false)
  switch (aviso.tipo) {
    case 'leitura':
      return (
        <Linha icone={<FileWarning />} nome={aviso.nome} texto={aviso.texto}>
          {aviso.corrigir && aviso.corrigir.length > 0 && (
            <BotaoDoClaude pasta={aviso.pasta} pedido={{ tipo: 'corrigir', problemas: aviso.corrigir }} rotulo={CORRIGIR} estilo="botao-2" pequeno />
          )}
        </Linha>
      )
    case 'problemas': {
      const rotulo = rotuloDosProblemas(aviso.problemas)
      const textos = aviso.problemas.map((p) => p.texto)
      return (
        <Linha
          icone={<TriangleAlert />}
          nome={aviso.nome}
          texto={
            <button
              className="-mx-1 inline-flex items-center gap-1 rounded px-1 font-semibold underline decoration-[color-mix(in_oklch,var(--texto)_30%,transparent)] underline-offset-[0.2em] hover:decoration-current"
              onClick={() => abrir((a) => !a)}
              aria-expanded={aberta}
              title={aberta ? 'Esconder a lista' : 'Ver a lista'}
            >
              {rotulo}
              <ChevronDown className={`size-3.5 transition-transform duration-200 ${aberta ? 'rotate-180' : ''}`} />
            </button>
          }
          lista={aberta && <Lista problemas={aviso.problemas} />}
        >
          <BotaoDoClaude pasta={aviso.pasta} pedido={{ tipo: 'corrigir', problemas: textos }} rotulo={CORRIGIR} estilo="botao-2" pequeno />
        </Linha>
      )
    }
    case 'velho':
      return (
        <Linha icone={<History />} nome={aviso.nome} texto={textoDoMapaVelho(aviso.mudaram)}>
          <BotaoDoClaude
            pasta={aviso.pasta}
            pedido={{ tipo: 'atualizar', mudaram: aviso.mudaram }}
            rotulo="Atualizar com o Claude Code"
            estilo="botao-2"
            pequeno
          />
          <button
            className="icone-botao pequeno"
            onClick={() => dispensar(aviso.dispensa)}
            aria-label="Esconder o aviso"
            title="Esconder este aviso até o launcher reabrir"
          >
            <X className="size-4" />
          </button>
        </Linha>
      )
    case 'docker':
      return <Linha icone={<Unplug />} texto="Docker fora do ar: sem o estado dos contêineres." />
  }
}

interface PropsDaLinha {
  icone: ReactNode
  /** O nome do app, na frente do texto (no subgrupo). */
  nome?: string | undefined
  texto: ReactNode
  /** O que abre embaixo da linha (a lista dos problemas). */
  lista?: ReactNode
  /** As ações, à direita. */
  children?: ReactNode
}

function Linha({ icone, nome, texto, lista, children }: PropsDaLinha) {
  return (
    <div className="px-8 py-2">
      <div className="flex min-h-[1.875rem] items-center gap-3 text-apoio">
        <span className="grid size-4 shrink-0 place-items-center text-texto-2 [&>svg]:size-4" aria-hidden="true">
          {icone}
        </span>
        <p className="min-w-0 flex-1" data-selecionavel>
          {nome && <span className="font-semibold">{nome}: </span>}
          {texto}
        </p>
        {children && <div className="-my-0.5 flex shrink-0 items-center gap-1.5">{children}</div>}
      </div>
      {lista}
    </div>
  )
}

/** Os problemas, um por linha, os erros primeiro (já vêm assim do avisosDaFaixa). */
function Lista({ problemas }: { problemas: Problema[] }) {
  return (
    <ul className="mt-1 mb-1 ml-7 grid max-h-[30vh] gap-1 overflow-y-auto pr-2 text-apoio" data-selecionavel>
      {problemas.map((p, i) => (
        <li key={i} className="flex gap-3">
          <span className="w-10 shrink-0 pt-px text-legenda font-semibold text-texto-3">{p.tipo === 'erro' ? 'Erro' : 'Aviso'}</span>
          <span className="min-w-0 text-texto-2">{p.texto}</span>
        </li>
      ))}
    </ul>
  )
}
