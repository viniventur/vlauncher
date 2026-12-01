// O que cada cartão e cada seta mostram além do desenho: o estado ao vivo dos cartões e as setas acesas, as setas
// realçadas de um cartão, quem ele chama e quem o chama, os fluxos que passam por ele e o caminho completo de cada
// pasta dele. Sem a loja e sem o DOM, para o teste: quem junta as fontes é o useVivo, e quem mostra é a gaveta.

import { caminhoNoDesenho, type Desenho, type FluxoDesenhado } from '../../lib/arquitetura/desenho'
import { dentroDaPasta } from '../../lib/arquitetura/formato'
import { estadoDoComponente, setaAcesa, type Estado, type FontesDoVivo } from '../../lib/arquitetura/vivo'
import { caminhoWindows } from '../../lib/texto'

/** O estado ao vivo de cada cartão, pela chave: `null` quando não há como saber (sem `vivo`, ou sem o Docker). */
export type Estados = Record<string, Estado | null>

/** O que o ponto do cartão quer dizer, na dica dele e na gaveta. */
export const ROTULO_DO_ESTADO: Record<Estado, string> = {
  rodando: 'Rodando',
  subindo: 'Subindo',
  falha: 'Com falha',
  parado: 'Parado',
}

/** O estado de cada cartão, com as fontes do app dele (as portas e os contêineres da pasta usada). */
export function estadosDosCartoes(desenho: Desenho, fontes: Record<string, FontesDoVivo>): Estados {
  const estados: Estados = {}
  for (const cartao of desenho.cartoes) {
    const doApp = fontes[cartao.appId]
    estados[cartao.chave] = doApp ? estadoDoComponente(cartao.componente.vivo, doApp) : null
  }
  return estados
}

/** Algum cartão do desenho diz o serviço do docker compose: só então o canvas pergunta ao Docker. */
export const temServico = (desenho: Desenho) => desenho.cartoes.some((c) => c.componente.vivo?.servico !== undefined)

/** As setas acesas: com as duas pontas pelo `setaAcesa`. A ponta num quadro conta como sem estado. */
export function setasAcesas(desenho: Desenho, estados: Estados): Set<string> {
  const cartoes = new Set(desenho.cartoes.map((c) => c.chave))
  const estadoDaPonta = (chave: string) => (cartoes.has(chave) ? (estados[chave] ?? null) : null)
  const acesas = new Set<string>()
  for (const seta of desenho.setas) {
    if (setaAcesa(estadoDaPonta(seta.de), estadoDaPonta(seta.para))) acesas.add(seta.chave)
  }
  return acesas
}

/** As setas de um cartão: as que saem dele e as que chegam nele. */
export function setasDoCartao(desenho: Desenho, chave: string): Set<string> {
  return new Set(desenho.setas.filter((s) => s.de === chave || s.para === chave).map((s) => s.chave))
}

/** Um cartão (ou o quadro de um app) ligado por uma seta ao cartão escolhido. */
export interface Vizinho {
  chave: string
  nome: string
  icone?: string
  /** O nome do app, quando o vizinho é de outro app (no mapa juntado). */
  app?: string
  /** É um cartão, que dá para escolher; senão, é o quadro de um app (a seta que chega nele por falta da entrada). */
  cartao: boolean
}

/** Quem o cartão chama (as setas que saem dele) e quem o chama (as que chegam), sem repetir, na ordem das setas. */
export function vizinhos(desenho: Desenho, chave: string): { chama: Vizinho[]; chamadoPor: Vizinho[] } {
  const appDe = (c: string) => desenho.cartoes.find((x) => x.chave === c)?.appId ?? desenho.quadros.find((q) => q.chave === c)?.appId
  const meuApp = appDe(chave)
  const nomeDoApp = (appId: string) => desenho.quadros.find((q) => q.appId === appId)?.nome
  const vizinho = (c: string): Vizinho | null => {
    const cartao = desenho.cartoes.find((x) => x.chave === c)
    if (cartao) {
      const { nome, icone } = cartao.componente
      const app = cartao.appId !== meuApp ? nomeDoApp(cartao.appId) : undefined
      return { chave: c, nome, cartao: true, ...(icone !== undefined && { icone }), ...(app !== undefined && { app }) }
    }
    const quadro = desenho.quadros.find((q) => q.chave === c)
    return quadro ? { chave: c, nome: quadro.nome, cartao: false } : null
  }
  const juntar = (chaves: string[]) => [...new Set(chaves)].flatMap((c) => vizinho(c) ?? [])
  return {
    chama: juntar(desenho.setas.filter((s) => s.de === chave).map((s) => s.para)),
    chamadoPor: juntar(desenho.setas.filter((s) => s.para === chave).map((s) => s.de)),
  }
}

/**
 * Os fluxos que passam pelo cartão: os que têm um passo nele e os que atravessam por ele entre dois passos (o
 * caminho que a requisição faz pelas setas, como o Caddy no caminho do navegador até o Nginx).
 */
export function fluxosDoCartao(desenho: Desenho, chave: string): FluxoDesenhado[] {
  return desenho.fluxos.filter((fluxo) =>
    fluxo.passos.some((passo, i) => {
      if (passo.em === chave) return true
      if (i === 0) return false
      const trechos = caminhoNoDesenho(desenho, fluxo.passos[i - 1]!.em, passo.em) ?? []
      return trechos.some((t) => t.de === chave || t.para === chave)
    }),
  )
}

/**
 * O cartão que uma tecla escolhe: o Enter ou o Espaço com o foco no próprio nó do cartão. Com o foco num botão de
 * dentro dele (o "↗ em X" da referência), nada: a tecla é do botão.
 */
export function cartaoPeloTeclado(tecla: string, foco: { no: string | null; noProprio: boolean }): string | null {
  if (tecla !== 'Enter' && tecla !== ' ') return null
  return foco.noProprio ? foco.no : null
}

/** A câmera do React Flow: o deslocamento, em pixels da tela, e o zoom. */
export interface Vista {
  x: number
  y: number
  zoom: number
}

/**
 * A vista que mostra o cartão inteiro, com uma folga em volta, andando o mínimo; `null` se ele já aparece (ou se a
 * área ainda não tem tamanho). O cartão vem em coordenadas do mapa; a área visível, em pixels da tela.
 */
export function vistaQueMostra(
  cartao: { x: number; y: number; largura: number; altura: number },
  vista: Vista,
  area: { largura: number; altura: number },
  folga = 32,
): Vista | null {
  if (area.largura <= 0 || area.altura <= 0) return null
  // Quanto andar num eixo: o fim que passou da borda volta para dentro; se não cabe inteiro, vale o começo.
  const andar = (comeco: number, tamanho: number, limite: number) => {
    let d = 0
    if (comeco + tamanho > limite - folga) d = limite - folga - (comeco + tamanho)
    if (comeco + d < folga) d = folga - comeco
    return d
  }
  const dx = andar(vista.x + cartao.x * vista.zoom, cartao.largura * vista.zoom, area.largura)
  const dy = andar(vista.y + cartao.y * vista.zoom, cartao.altura * vista.zoom, area.altura)
  return dx === 0 && dy === 0 ? null : { x: vista.x + dx, y: vista.y + dy, zoom: vista.zoom }
}

/**
 * O caminho de uma pasta do mapa (relativa à pasta do app, com `/` ou `\`) dentro da pasta do app, como o Windows
 * escreve. `null` para o caminho que sairia dela (com a unidade, a barra no começo ou o `..`): esse não abre.
 */
export function caminhoNaPasta(pasta: string, caminho: string): string | null {
  if (!dentroDaPasta(caminho)) return null
  const relativo = caminhoWindows(caminho).replace(/^\.\\+/, '')
  const base = caminhoWindows(pasta)
  if (relativo === '' || relativo === '.') return base
  return `${base.replace(/\\+$/, '')}\\${relativo}`
}
