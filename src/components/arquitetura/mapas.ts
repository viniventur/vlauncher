// O que o canvas sabe de cada mapa aberto: a última leitura do docs/arquitetura.json, o texto conferido e a
// última versão que abriu; de que pasta ele vem; e as entradas do desenho. Sem a loja e sem o DOM, para o teste:
// quem pergunta ao núcleo de 2 em 2 s é o useMapas.

import { chaveDoNome, localDoApp, pastaDoApp, todosOsApps } from '../../lib/apps'
import { lerMapa, type Conferido } from '../../lib/arquitetura/conferir'
import type { Desenho, EntradaDoDesenho } from '../../lib/arquitetura/desenho'
import type { Mapa, Problema } from '../../lib/arquitetura/formato'
import { nomeDaPasta } from '../../lib/texto'
import type { App, Config, LeituraDoMapa, SituacaoDoMapa } from '../../lib/tipos'
import type { AlvoDaArquitetura } from '../../lib/ui'

export interface MapaDoApp {
  /** Como foi a última leitura: `erro` é o núcleo que não conseguiu ler (o arquivo grande demais, por exemplo). */
  leitura: 'carregando' | 'ausente' | 'pastaSumiu' | 'erro' | 'lido'
  /** A mensagem do núcleo, na leitura com erro. */
  erro?: string
  /** O último texto lido, conferido pelo lerMapa. */
  conferido: Conferido | null
  /** O último mapa que abriu: o arquivo que quebrou continua desenhado como estava. */
  ultimaBoa: Mapa | null
  /** A data de modificação do último texto lido, em milissegundos. */
  modificado: number | null
}

export const CARREGANDO: MapaDoApp = { leitura: 'carregando', conferido: null, ultimaBoa: null, modificado: null }

/** O mapa depois de uma leitura. Nada mudou (`igual`, ou de novo sem arquivo): o mesmo objeto, sem desenhar de novo. */
export function aplicarLeitura(antes: MapaDoApp, leitura: LeituraDoMapa): MapaDoApp {
  switch (leitura.estado) {
    case 'igual':
      return antes
    case 'ausente':
    case 'pastaSumiu':
      return antes.leitura === leitura.estado ? antes : { leitura: leitura.estado, conferido: null, ultimaBoa: null, modificado: null }
    case 'lido': {
      const conferido = lerMapa(leitura.texto)
      return { leitura: 'lido', conferido, ultimaBoa: conferido.mapa ?? antes.ultimaBoa, modificado: leitura.modificado }
    }
  }
}

/** O mapa depois de uma leitura que falhou: a mensagem do núcleo, e o resto como estava. */
export function falhaNaLeitura(antes: MapaDoApp, erro: unknown): MapaDoApp {
  const mensagem = erro instanceof Error ? erro.message : String(erro)
  return antes.leitura === 'erro' && antes.erro === mensagem ? antes : { ...antes, leitura: 'erro', erro: mensagem }
}

/** A data que vai na próxima pergunta ao núcleo. Depois de um erro, nenhuma: o texto volta inteiro, mesmo sem mudar. */
export const conhecidoDe = (mapa: MapaDoApp) => (mapa.leitura === 'erro' ? null : mapa.modificado)

/** A pasta e o local de onde vem o mapa do app: a worktree do `vl arquitetura`, se veio dela, ou a de "Onde rodar". */
export function lugarNoMapa(app: App, alvo: AlvoDaArquitetura): { pasta: string; local: string } {
  return alvo.pastas?.[app.id] ?? { pasta: pastaDoApp(app), local: localDoApp(app) }
}

/** O app do launcher que um `repositorio` indica: pela pasta principal e, senão, pelo nome. */
export function appDoRepositorio(config: Config, repositorio: string): string | null {
  const chave = chaveDoNome(repositorio)
  if (!chave) return null
  const apps = todosOsApps(config).map(({ app }) => app)
  const achado = apps.find((a) => chaveDoNome(nomeDaPasta(a.pasta)) === chave) ?? apps.find((a) => chaveDoNome(a.nome) === chave)
  return achado?.id ?? null
}

/** As entradas do desenhar: cada app com o local escolhido e a última versão boa do mapa dele. */
export function entradasDoDesenho(apps: App[], alvo: AlvoDaArquitetura, mapas: Record<string, MapaDoApp>): EntradaDoDesenho[] {
  return apps.map((app) => ({
    appId: app.id,
    nome: app.nome,
    local: lugarNoMapa(app, alvo).local,
    repositorio: nomeDaPasta(app.pasta),
    mapa: mapas[app.id]?.ultimaBoa ?? null,
  }))
}

/** O que o canvas de um app mostra no lugar do desenho, ou `desenho`. */
export type Situacao =
  | { tipo: 'carregando' }
  | { tipo: 'ausente' }
  | { tipo: 'pastaSumiu' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'quebrado'; problema: string }
  | { tipo: 'desenho' }

/** Com uma versão boa, o desenho (a faixa avisa o resto); sem ela, o porquê. */
export function situacaoDoApp(mapa: MapaDoApp): Situacao {
  if (mapa.ultimaBoa) return { tipo: 'desenho' }
  switch (mapa.leitura) {
    case 'carregando':
    case 'ausente':
    case 'pastaSumiu':
      return { tipo: mapa.leitura }
    case 'erro':
      return { tipo: 'erro', mensagem: mapa.erro ?? '' }
    case 'lido': {
      const erros = (mapa.conferido?.problemas ?? []).filter((p) => p.tipo === 'erro').map((p) => p.texto)
      return { tipo: 'quebrado', problema: erros.join('; ') }
    }
  }
}

/**
 * Os problemas do mapa de um app, sem o nome dele na frente: os do arquivo e os do desenho (no mapa juntado, os que
 * são dele, pelo `appId`; sem ele, pelo nome na frente do texto). O erro do arquivo que não abre fica de fora: quem o
 * mostra é a faixa da leitura, ou a página.
 */
export function problemasDoApp(app: App, mapa: MapaDoApp | undefined, desenho: Desenho, juntar: boolean): Problema[] {
  const conferido = mapa?.conferido
  const doArquivo = conferido?.mapa ? conferido.problemas : []
  if (!juntar) return [...doArquivo, ...desenho.problemas]
  const prefixo = `${app.nome}: `
  const doDesenho = desenho.problemas.flatMap(({ appId, ...p }) => {
    const deste = appId !== undefined ? appId === app.id : p.texto.startsWith(prefixo)
    return deste ? [{ ...p, texto: p.texto.startsWith(prefixo) ? p.texto.slice(prefixo.length) : p.texto }] : []
  })
  return [...doArquivo, ...doDesenho]
}

/**
 * A data do "atualizado há", em milissegundos: a do último commit do mapa, quando há um e o arquivo não está sendo
 * editado; senão (antes do commit, sem git, ou antes de o git responder), a de modificação. Sem arquivo, nenhuma.
 */
export function dataDoMapa(modificado: number | null, situacao: SituacaoDoMapa | null | undefined): number | null {
  if (modificado === null) return null
  if (situacao && situacao.commit !== null && situacao.data !== null && !situacao.editando) return situacao.data * 1000
  return modificado
}
