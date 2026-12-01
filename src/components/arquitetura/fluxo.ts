// O modo fluxo do canvas: a requisição andando pelos cartões, um passo de cada vez. A máquina de estados (escolher,
// avançar, chegar, andar à mão, pausar, segurar, ver de novo, sair), a viagem de cada passo (as setas por onde a
// bolinha anda, ou a seta provisória quando elas não levam de um cartão ao outro), onde a bolinha para, o que acende
// e o que as teclas fazem. Sem o DOM e sem o React Flow, para o teste: quem anima é a Bolinha, e quem conta o tempo
// é o useFluxo.

import { caminhoNoDesenho, porDentro, type Desenho, type FluxoDesenhado, type SetaDesenhada } from '../../lib/arquitetura/desenho'
import { CARTAO, lados } from '../../lib/arquitetura/grade'

export interface EstadoDoFluxo {
  /** A chave do fluxo (`app:id`). */
  chave: string
  /** O passo atual, a partir de 0. */
  passo: number
  /** A bolinha está a caminho do passo atual: o cartão dele ainda não acendeu. */
  viajando: boolean
  /** Parado pelo espaço ou pelo ⏸: nem a viagem nem o tempo do passo andam. */
  pausado: boolean
  /** O mouse sobre a barra: o tempo do passo não conta. */
  segurando: boolean
}

export type AcaoDoFluxo =
  /** Entra no fluxo, no primeiro passo (que não viaja). */
  | { tipo: 'escolher'; chave: string; total: number }
  /** Sozinho, quando o tempo do passo acaba: a bolinha viaja até o próximo. */
  | { tipo: 'avancar'; total: number }
  /** A bolinha chegou ao cartão do passo; no último, o fluxo acabou. */
  | { tipo: 'chegar' }
  /** À mão (▶, →): o próximo passo, sem viagem. */
  | { tipo: 'proximo'; total: number }
  /** À mão (◀, ←): o passo anterior, sem viagem. */
  | { tipo: 'anterior'; total: number }
  | { tipo: 'pausar' }
  | { tipo: 'continuar' }
  | { tipo: 'segurar' }
  | { tipo: 'soltar' }
  | { tipo: 'verDeNovo' }
  | { tipo: 'sair' }

/** O fluxo parado num passo (o `?fluxo=&passo=` do modo de exemplo), pausado. */
export function pausadoNoPasso(chave: string, passo: number): EstadoDoFluxo {
  return { chave, passo: Math.max(0, passo), viajando: false, pausado: true, segurando: false }
}

/**
 * O passo dentro do fluxo. O guardado pode ter passado do fim (o `?passo=99` do modo de exemplo, ou o arquivo que
 * encolheu): as ações que andam o trazem para o último antes de andar, e o ◀ age no primeiro toque.
 */
function limitado(estado: EstadoDoFluxo, total: number): EstadoDoFluxo {
  return estado.passo > total - 1 ? { ...estado, passo: Math.max(0, total - 1), viajando: false } : estado
}

export function reduzirFluxo(anterior: EstadoDoFluxo | null, acao: AcaoDoFluxo): EstadoDoFluxo | null {
  if (acao.tipo === 'escolher') {
    if (acao.total < 1) return null
    return { chave: acao.chave, passo: 0, viajando: false, pausado: false, segurando: false }
  }
  if (!anterior) return null
  const estado = 'total' in acao ? limitado(anterior, acao.total) : anterior
  switch (acao.tipo) {
    case 'avancar':
      if (estado.viajando || estado.pausado || estado.segurando || estado.passo >= acao.total - 1) return estado
      return { ...estado, passo: estado.passo + 1, viajando: true }
    case 'chegar':
      return estado.viajando ? { ...estado, viajando: false } : estado
    case 'proximo':
      if (estado.passo >= acao.total - 1) return estado.viajando ? { ...estado, viajando: false } : estado
      return { ...estado, passo: estado.passo + 1, viajando: false }
    case 'anterior':
      if (estado.passo <= 0) return estado
      return { ...estado, passo: estado.passo - 1, viajando: false }
    case 'pausar':
      return estado.pausado ? estado : { ...estado, pausado: true }
    case 'continuar':
      return estado.pausado ? { ...estado, pausado: false } : estado
    case 'segurar':
      return estado.segurando ? estado : { ...estado, segurando: true }
    case 'soltar':
      return estado.segurando ? { ...estado, segurando: false } : estado
    case 'verDeNovo':
      return { ...estado, passo: 0, viajando: false, pausado: false }
    case 'sair':
      return null
  }
}

/** O fluxo acabou: a bolinha chegou ao último passo. */
export const acabou = (estado: EstadoDoFluxo, total: number) => !estado.viajando && estado.passo >= total - 1

/** O botão do meio da barra (e o espaço): pausa, continua ou, no fim, vê de novo. */
export function acaoDoMeio(estado: EstadoDoFluxo, total: number): AcaoDoFluxo {
  if (acabou(estado, total)) return { tipo: 'verDeNovo' }
  return estado.pausado ? { tipo: 'continuar' } : { tipo: 'pausar' }
}

/** O que uma tecla faz no modo fluxo: o espaço é o botão do meio; ← e → andam um passo. O Esc é do Canvas. */
export function acaoDaTecla(tecla: string, estado: EstadoDoFluxo, total: number): AcaoDoFluxo | null {
  switch (tecla) {
    case ' ':
      return acaoDoMeio(estado, total)
    case 'ArrowRight':
      return { tipo: 'proximo', total }
    case 'ArrowLeft':
      return { tipo: 'anterior', total }
    default:
      return null
  }
}

/** Um trecho da viagem: a seta por onde a bolinha anda e o sentido. */
export interface TrechoDaViagem {
  /** A chave da seta (a do `caminhosDasSetas`); `null` na passagem do quadro de um app para um cartão dele, sem seta. */
  seta: string | null
  de: string
  para: string
  /** Contra a seta: a resposta voltando. A bolinha anda do fim do caminho para o começo. */
  volta: boolean
}

export interface ViagemDoPasso {
  trechos: TrechoDaViagem[]
  /** Quando as setas não levam do passo anterior ao atual: a seta provisória entre os dois, tracejada. */
  provisoria: SetaDesenhada | null
}

const SEM_VIAGEM: ViagemDoPasso = { trechos: [], provisoria: null }

export const chaveDaProvisoria = (fluxo: string, passo: number) => `provisoria:${fluxo}:${passo}`

/** A caixa de um cartão ou de um quadro do desenho, pela chave. */
function caixaDe(desenho: Desenho, chave: string) {
  const cartao = desenho.cartoes.find((c) => c.chave === chave)
  if (cartao) return { x: cartao.x, y: cartao.y, ...CARTAO }
  const quadro = desenho.quadros.find((q) => q.chave === chave)
  return quadro ? { x: quadro.x, y: quadro.y, largura: quadro.largura, altura: quadro.altura } : null
}

const centroDe = (caixa: { x: number; y: number; largura: number; altura: number }) => ({
  x: caixa.x + caixa.largura / 2,
  y: caixa.y + caixa.altura / 2,
})

/**
 * A viagem até o passo `i`: os trechos do caminho do passo anterior até ele, pelas setas (e pelos quadros, no mapa
 * juntado). Sem caminho, uma seta provisória do cartão anterior ao atual. O primeiro passo não viaja.
 */
export function viagemDoPasso(desenho: Desenho, fluxo: FluxoDesenhado, i: number): ViagemDoPasso {
  if (i <= 0 || i >= fluxo.passos.length) return SEM_VIAGEM
  const de = fluxo.passos[i - 1]!.em
  const para = fluxo.passos[i]!.em
  const caminho = caminhoNoDesenho(desenho, de, para)
  if (caminho) {
    return {
      trechos: caminho.map((t) => ({ seta: porDentro(t.aresta) ? null : t.aresta, de: t.de, para: t.para, volta: t.volta })),
      provisoria: null,
    }
  }
  const caixaDoAnterior = caixaDe(desenho, de)
  const caixaDoAtual = caixaDe(desenho, para)
  if (!caixaDoAnterior || !caixaDoAtual) return SEM_VIAGEM
  const chave = chaveDaProvisoria(fluxo.chave, i)
  const provisoria: SetaDesenhada = { chave, de, para, tracejada: true, ...lados(centroDe(caixaDoAnterior), centroDe(caixaDoAtual)) }
  return { trechos: [{ seta: chave, de, para, volta: false }], provisoria }
}

/** Os cartões (e os quadros) por onde o fluxo passa: os passos e os que ficam no caminho entre eles. Os outros esmaecem. */
export function cartoesDoFluxo(desenho: Desenho, fluxo: FluxoDesenhado): Set<string> {
  const chaves = new Set<string>()
  for (const [i, passo] of fluxo.passos.entries()) {
    chaves.add(passo.em)
    for (const t of viagemDoPasso(desenho, fluxo, i).trechos) {
      chaves.add(t.de)
      chaves.add(t.para)
    }
  }
  return chaves
}

/** Um lugar de uma seta: o começo (`0%`) ou o fim (`100%`) do caminho dela. */
export interface PontaDeSeta {
  seta: string
  distancia: '0%' | '100%'
}

/** Onde a bolinha para num passo: a primeira ponta de seta que existir na tela e, sem nenhuma, um ponto do cartão. */
export interface Pouso {
  pontas: PontaDeSeta[]
  ponto: { x: number; y: number }
}

/**
 * Onde a bolinha fica no passo, sem andar: onde ela chegou (o fim do último trecho da viagem até ele, se ele é uma
 * seta) ou, senão, de onde ela vai sair (o começo do primeiro trecho da viagem seguinte, se ele é uma seta, e não a
 * provisória, que ainda não está na tela). Por último, no meio da borda de cima do cartão (ou do quadro).
 */
export function pousoDoPasso(desenho: Desenho, fluxo: FluxoDesenhado, i: number): Pouso {
  const pontas: PontaDeSeta[] = []
  // Só as setas que encostam no cartão: o último trecho da chegada e o primeiro da saída. Um trecho `dentro:` ali (a
  // passagem pelo quadro do app) deixa a ponta da seta na borda do quadro, longe do cartão.
  const ultimo = viagemDoPasso(desenho, fluxo, i).trechos.at(-1)
  if (ultimo?.seta) pontas.push({ seta: ultimo.seta, distancia: ultimo.volta ? '0%' : '100%' })
  const saida = viagemDoPasso(desenho, fluxo, i + 1)
  const primeiro = saida.provisoria ? undefined : saida.trechos[0]
  const deSaida: PontaDeSeta | null = primeiro?.seta
    ? { seta: primeiro.seta, distancia: primeiro.volta ? '100%' : '0%' }
    : null
  if (deSaida && !pontas.some((p) => p.seta === deSaida.seta && p.distancia === deSaida.distancia)) pontas.push(deSaida)
  const caixa = caixaDe(desenho, fluxo.passos[i]?.em ?? '')
  return { pontas, ponto: caixa ? { x: caixa.x + caixa.largura / 2, y: caixa.y } : { x: 0, y: 0 } }
}

/** O que o modo fluxo acende no mapa. */
export interface DestaqueDoFluxo {
  /** Os cartões por onde o fluxo passa; os outros esmaecem. */
  cartoes: Set<string>
  /** O cartão aceso: o do passo atual ou, enquanto a bolinha viaja até ele, o do anterior. */
  aceso: string | null
  /** As setas dos trechos do passo atual, no destaque; as outras esmaecem. */
  setas: Set<string>
}

export function destaqueDoFluxo(cartoes: Set<string>, fluxo: FluxoDesenhado, estado: EstadoDoFluxo, viagem: ViagemDoPasso): DestaqueDoFluxo {
  const passo = estado.viajando ? estado.passo - 1 : estado.passo
  return {
    cartoes,
    aceso: fluxo.passos[passo]?.em ?? null,
    setas: new Set(viagem.trechos.flatMap((t) => t.seta ?? [])),
  }
}
