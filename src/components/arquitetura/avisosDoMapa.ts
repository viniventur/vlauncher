// O que a faixa de avisos do canvas diz, logo abaixo do cabeçalho, uma linha por aviso e nesta ordem: o arquivo que
// não abre (mostrando a última versão boa), os problemas do mapa, o mapa velho pelo git e o Docker fora do ar. No
// subgrupo, cada linha leva o nome do app, e as ações valem para a pasta dele. Sem a loja e sem o DOM, para o teste:
// quem desenha é a Faixa.

import type { Desenho } from '../../lib/arquitetura/desenho'
import type { Problema } from '../../lib/arquitetura/formato'
import { listaComE } from '../../lib/arquitetura/pedidos'
import { caminhoWindows } from '../../lib/texto'
import type { App, SituacaoDoMapa } from '../../lib/tipos'
import { problemasDoApp, type MapaDoApp } from './mapas'

/** "Pode estar desatualizado: A, B e C mudaram depois do mapa." Até três nomes; mais que isso, "A, B e mais N". */
export function textoDoMapaVelho(mudaram: string[]): string {
  const nomes = mudaram.length > 3 ? [...mudaram.slice(0, 2), `mais ${mudaram.length - 2}`] : mudaram
  return `Pode estar desatualizado: ${listaComE(nomes)} ${mudaram.length === 1 ? 'mudou' : 'mudaram'} depois do mapa.`
}

/** "3 problemas no mapa" com algum erro, "2 avisos no mapa" só com avisos; no singular, quando é um. */
export function rotuloDosProblemas(problemas: Problema[]): string {
  const n = problemas.length
  const [um, varios] = problemas.some((p) => p.tipo === 'erro') ? ['problema', 'problemas'] : ['aviso', 'avisos']
  return `${n} ${n === 1 ? um : varios} no mapa`
}

/** Os erros primeiro, depois os avisos, cada grupo na ordem em que veio. */
export const errosPrimeiro = (problemas: Problema[]) => [
  ...problemas.filter((p) => p.tipo === 'erro'),
  ...problemas.filter((p) => p.tipo !== 'erro'),
]

/**
 * O aviso de mapa velho dispensado (o ×), até o launcher reabrir: pela pasta e pelo commit da base. Quando o Claude
 * confere o mapa, o commit dele vira a base nova: o aviso que ainda valer volta.
 */
export const chaveDeDispensa = (pasta: string, commit: string | null) => `${caminhoWindows(pasta).toLowerCase()}@${commit ?? ''}`

const minuscula = (texto: string) => texto.charAt(0).toLowerCase() + texto.slice(1)
const semPonto = (texto: string) => texto.replace(/\.$/, '')
const MOSTRANDO = ': mostrando a última versão boa.'

/**
 * O erro do JSON que não abre (o texto do lerMapa), para a faixa: "O arquivo tem um erro (linha 42, coluna 7)", com
 * a última versão boa à vista ou sem ela.
 */
export function textoDoArquivoQuebrado(erro: string, comVersaoBoa: boolean): string {
  const posicao = /\(linha \d+, coluna \d+\)/.exec(erro)?.[0]
  const qual = posicao ? ` ${posicao}` : erro === '' || erro.startsWith('O JSON não abre') ? '' : ` (${minuscula(erro)})`
  return `O arquivo tem um erro${qual}${comVersaoBoa ? MOSTRANDO : '.'}`
}

/** Um app aberto no canvas, para a faixa: a pasta de onde vem o mapa, a leitura dele e a situação pelo git. */
export interface AppNaFaixa {
  app: App
  pasta: string
  mapa: MapaDoApp | undefined
  /** `null` é sem git (sem aviso); `undefined`, antes de o git responder. */
  situacao: SituacaoDoMapa | null | undefined
}

interface DoApp {
  chave: string
  /** O nome do app, na frente do texto: só no subgrupo. */
  nome?: string
  pasta: string
}

export type AvisoDaFaixa =
  /** O arquivo que não abre (ou a pasta que sumiu); `corrigir`, os erros do JSON, que o Claude Code pode corrigir. */
  | (DoApp & { tipo: 'leitura'; texto: string; corrigir?: string[] })
  | (DoApp & { tipo: 'problemas'; problemas: Problema[] })
  | (DoApp & { tipo: 'velho'; mudaram: string[]; dispensa: string })
  | { tipo: 'docker'; chave: string }

export interface OpcoesDaFaixa {
  /** O mapa juntado de um subgrupo. */
  juntar: boolean
  /** O Docker não respondeu, com algum `servico` no desenho. */
  dockerFora: boolean
  /** As chaves dos avisos de mapa velho dispensados (`chaveDeDispensa`). */
  dispensados: ReadonlySet<string>
}

/**
 * O porquê de a leitura do app não estar em dia: o JSON que não abre, o erro do núcleo (o arquivo grande demais) ou a
 * pasta que sumiu. No app sozinho, só com a última versão boa à vista: sem ela, quem diz é a página inteira.
 */
function avisoDaLeitura(mapa: MapaDoApp, pasta: string, juntar: boolean): { texto: string; corrigir?: string[] } | null {
  const comVersaoBoa = mapa.ultimaBoa !== null
  if (!juntar && !comVersaoBoa) return null
  switch (mapa.leitura) {
    case 'lido': {
      if (!mapa.conferido || mapa.conferido.mapa) return null
      const erros = mapa.conferido.problemas.filter((p) => p.tipo === 'erro').map((p) => p.texto)
      return { texto: textoDoArquivoQuebrado(erros[0] ?? '', comVersaoBoa), corrigir: erros }
    }
    case 'erro': {
      const erro = mapa.erro ?? 'Não consegui ler o arquivo.'
      return { texto: comVersaoBoa ? `${semPonto(erro)}${MOSTRANDO}` : erro }
    }
    case 'pastaSumiu':
      return { texto: `A pasta ${pasta} não existe mais.` }
    default:
      return null
  }
}

/** As linhas da faixa, na ordem: as leituras, os problemas, os mapas velhos e o Docker. Vazia, a faixa some. */
export function avisosDaFaixa(apps: AppNaFaixa[], desenho: Desenho, opcoes: OpcoesDaFaixa): AvisoDaFaixa[] {
  const { juntar } = opcoes
  const doApp = ({ app, pasta }: AppNaFaixa, tipo: string): DoApp => ({
    chave: `${tipo}:${app.id}`,
    ...(juntar && { nome: app.nome }),
    pasta,
  })

  const leituras = apps.flatMap((a): AvisoDaFaixa[] => {
    const aviso = a.mapa && avisoDaLeitura(a.mapa, a.pasta, juntar)
    return aviso ? [{ ...doApp(a, 'leitura'), tipo: 'leitura', ...aviso }] : []
  })

  const problemas = apps.flatMap((a): AvisoDaFaixa[] => {
    const lista = errosPrimeiro(problemasDoApp(a.app, a.mapa, desenho, juntar))
    return lista.length > 0 ? [{ ...doApp(a, 'problemas'), tipo: 'problemas', problemas: lista }] : []
  })

  const velhos = apps.flatMap((a): AvisoDaFaixa[] => {
    const { situacao } = a
    if (!a.mapa?.ultimaBoa || !situacao || situacao.editando || situacao.mudaram.length === 0) return []
    const dispensa = chaveDeDispensa(a.pasta, situacao.commit)
    if (opcoes.dispensados.has(dispensa)) return []
    return [{ ...doApp(a, 'velho'), tipo: 'velho', mudaram: situacao.mudaram, dispensa }]
  })

  const docker: AvisoDaFaixa[] = opcoes.dockerFora ? [{ tipo: 'docker', chave: 'docker' }] : []
  return [...leituras, ...problemas, ...velhos, ...docker]
}
