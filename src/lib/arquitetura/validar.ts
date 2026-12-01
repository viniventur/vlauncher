// O `vl arquitetura --validar` (src/lib/canal.ts): confere o docs/arquitetura.json de um app, ou o de cada app
// de um subgrupo e as referências entre eles, com as mesmas funções do canvas (o lerMapa e o desenhar), e monta
// a resposta: o texto para o terminal (é o que o Claude Code lê) e os dados do --json. Quem lê os arquivos é o
// canal, pelo núcleo; aqui fica só o que dá para testar sem a loja.

import type { RespostaDoCanal } from '../tipos'
import { lerMapa } from './conferir'
import { desenhar, type EntradaDoDesenho } from './desenho'
import { ARQUIVO_DO_MAPA, type Mapa, type Problema } from './formato'

/** O docs/arquitetura.json de uma pasta, como o núcleo o leu: o texto, ou por que ele não veio. */
export type Arquivo =
  | { estado: 'lido'; texto: string }
  | { estado: 'ausente' }
  | { estado: 'pastaSumiu' }
  | { estado: 'falhou'; erro: string }

/** O mapa de um app (ou, fora de um app do launcher, o da pasta de onde o `vl` foi chamado). */
export interface MapaAConferir {
  /** O id do app (ou a pasta): a chave do mapa no desenho juntado. */
  id: string
  nome: string
  /** De onde o arquivo veio: a worktree de onde o `vl` foi chamado ou a escolhida em "Onde rodar". */
  pasta: string
  /** O nome da pasta principal do app, que o `repositorio` dos outros mapas cita. */
  repositorio: string
  arquivo: Arquivo
}

interface DadosDoMapa {
  pasta: string
  componentes: number
  ligacoes: number
  fluxos: number
  problemas: Problema[]
}

/** O que a conferência de um mapa diz, antes de virar o texto de um app sozinho ou o bloco dele no subgrupo. */
interface Conferencia {
  ok: boolean
  erro?: string
  /** "ok: 10 componentes, 9 ligações, 2 fluxos." Só sem erro. */
  resumo?: string
  /** Os erros e depois os avisos, cada lista com o título. */
  listas: string[][]
  /** Só com o arquivo lido. */
  dados?: DadosDoMapa
  mapa: Mapa | null
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Por que não há o que conferir: o arquivo que falta, a pasta que sumiu, o erro do núcleo ao ler. */
function semArquivo(arquivo: Exclude<Arquivo, { estado: 'lido' }>, pasta: string): string {
  switch (arquivo.estado) {
    case 'ausente':
      return `Não há ${ARQUIVO_DO_MAPA} em ${pasta}. Para criar, peça ao Claude Code (a skill vlauncher-arquitetura).`
    case 'pastaSumiu':
      return `A pasta ${pasta} não existe.`
    case 'falhou':
      return arquivo.erro
  }
}

function listar(problemas: Problema[]): string[][] {
  const tipos: [Problema['tipo'], string][] = [
    ['erro', 'Erros:'],
    ['aviso', 'Avisos:'],
  ]
  return tipos.flatMap(([tipo, titulo]) => {
    const deste = problemas.filter((p) => p.tipo === tipo)
    return deste.length > 0 ? [[titulo, ...deste.map((p) => `  - ${p.texto}`)]] : []
  })
}

// O local só aparece no título do quadro, que a conferência não mostra.
const entrada = ({ id, nome, repositorio }: MapaAConferir, mapa: Mapa | null): EntradaDoDesenho => ({
  appId: id,
  nome,
  local: '',
  repositorio,
  mapa,
})

/**
 * Confere um mapa: o lerMapa e, num app sozinho, o desenhar dele (a grade e os caminhos dos fluxos). No
 * subgrupo, o desenhar é o dos mapas juntos, à parte. O desenhar só roda com o mapa lido, mesmo com erro: o
 * canvas desenha o que sobra.
 */
function conferir(alvo: MapaAConferir, sozinho: boolean): Conferencia {
  const { arquivo, pasta, nome } = alvo
  if (arquivo.estado !== 'lido') return { ok: false, erro: semArquivo(arquivo, pasta), listas: [], mapa: null }
  const { mapa, problemas: doArquivo } = lerMapa(arquivo.texto)
  const doDesenho = sozinho && mapa ? desenhar([entrada(alvo, mapa)], { quadros: false }).problemas : []
  const problemas = [...doArquivo, ...doDesenho]
  const dados: DadosDoMapa = {
    pasta,
    componentes: mapa?.componentes.length ?? 0,
    ligacoes: mapa?.ligacoes.length ?? 0,
    fluxos: mapa?.fluxos.length ?? 0,
    problemas,
  }
  const erros = problemas.filter((p) => p.tipo === 'erro').length
  // Sem o mapa (o JSON que não abre), sempre há erro.
  if (erros > 0 || !mapa) {
    return { ok: false, erro: `O ${ARQUIVO_DO_MAPA} de ${nome} tem ${plural(erros, 'erro', 'erros')}.`, listas: listar(problemas), dados, mapa }
  }
  const contas = [
    plural(dados.componentes, 'componente', 'componentes'),
    plural(dados.ligacoes, 'ligação', 'ligações'),
    plural(dados.fluxos, 'fluxo', 'fluxos'),
  ]
  return { ok: true, resumo: `ok: ${contas.join(', ')}.`, listas: listar(problemas), dados, mapa }
}

/** A resposta para um app: o resumo ou o erro, e as listas, separados por uma linha em branco. */
export function conferirApp(alvo: MapaAConferir): RespostaDoCanal {
  const { ok, erro, resumo, listas, dados } = conferir(alvo, true)
  const resposta: RespostaDoCanal = { ok }
  if (erro) resposta.erro = erro
  const partes = [...(resumo ? [resumo] : []), ...listas.map((l) => l.join('\n'))]
  if (partes.length > 0) resposta.texto = partes.join('\n\n')
  if (dados) resposta.dados = dados
  return resposta
}

/** Um bloco do texto do subgrupo: o título e, embaixo, as linhas recuadas. */
const bloco = (titulo: string, linhas: string[]) => [`${titulo}:`, ...linhas.map((l) => `  ${l}`)].join('\n')

/**
 * A resposta para um subgrupo: um bloco por app (o lerMapa de cada um) e, no fim, os mapas juntos (o desenhar
 * com quadros, como no canvas: as referências entre eles e, com o nome do app na frente, a grade e os caminhos
 * de cada um). O `ok` só se todos os apps passarem.
 */
export function conferirSubgrupo(nome: string, alvos: MapaAConferir[]): RespostaDoCanal {
  const conferidos = alvos.map((alvo) => conferir(alvo, false))
  const entradas = alvos.map((alvo, i) => entrada(alvo, conferidos[i]!.mapa))
  const juntos = entradas.some((e) => e.mapa) ? desenhar(entradas, { quadros: true }).problemas : null

  const blocos = conferidos.map(({ erro, resumo, listas }, i) =>
    bloco(alvos[i]!.nome, [...(erro ? [erro] : []), ...(resumo ? [resumo] : []), ...listas.flat()]),
  )
  if (juntos) blocos.push(bloco('Os mapas juntos', juntos.length > 0 ? listar(juntos).flat() : ['ok, sem avisos.']))
  const texto = [`Subgrupo ${nome}: ${alvos.map((a) => a.nome).join(', ')}.`, ...blocos].join('\n\n')
  const dados = {
    apps: conferidos.map(({ ok, erro, dados }, i) => ({ app: alvos[i]!.nome, ok, erro: erro ?? null, dados: dados ?? null })),
    // Sem o appId, que é o id interno do launcher: o nome do app já vai na frente do texto.
    problemas: (juntos ?? []).map(({ tipo, texto }) => ({ tipo, texto })),
  }

  const falhas = conferidos.filter((c) => !c.ok).length
  if (falhas === 0) return { ok: true, texto, dados }
  const quais = falhas === 1 ? 'Um app' : `${falhas} apps`
  return { ok: false, erro: `${quais} de ${nome} não ${falhas === 1 ? 'passou' : 'passaram'} na conferência.`, texto, dados }
}
