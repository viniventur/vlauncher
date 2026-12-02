import { chaveDoNome } from '../apps'
import { caminho, type Aresta, type Trecho } from './fluxos'
import type { Componente, Fluxo, Mapa, Problema, Zona } from './formato'
import { CARTAO, PASSO, caixaDaZona, lados, posicionar, type Lado } from './grade'
import { ordenar, type Apontadas } from './ordem'

// O que o canvas desenha, com as chaves finais: os cartões, as zonas, as setas e os fluxos de um mapa só (o
// painel de um app) ou de vários juntos, um quadro por app (o subgrupo, com o front e a API em repositórios
// separados). Recebe os mapas já conferidos pelo lerMapa: ids únicos e referências internas válidas.

export interface EntradaDoDesenho {
  appId: string
  nome: string
  local: string
  /** O nome da pasta principal do app, para casar com o `repositorio` dos outros mapas. */
  repositorio: string
  mapa: Mapa | null
}

export interface Referencia {
  repositorio: string
  appId: string | null
}

export interface CartaoDesenhado {
  chave: string
  appId: string
  componente: Componente
  x: number
  y: number
  referencia?: Referencia
}

export interface ZonaDesenhada {
  chave: string
  appId: string
  zona: Zona
  x: number
  y: number
  largura: number
  altura: number
}

export interface QuadroDesenhado {
  chave: string
  appId: string
  nome: string
  local: string
  x: number
  y: number
  largura: number
  altura: number
  vazio: boolean
}

export interface SetaDesenhada {
  chave: string
  de: string
  para: string
  rotulo?: string
  tracejada?: boolean
  saida: Lado
  entrada: Lado
}

export interface PassoDesenhado {
  em: string
  texto: string
}

export interface FluxoDesenhado {
  chave: string
  appId: string
  nome: string
  passos: PassoDesenhado[]
}

export interface Desenho {
  cartoes: CartaoDesenhado[]
  zonas: ZonaDesenhada[]
  quadros: QuadroDesenhado[]
  setas: SetaDesenhada[]
  fluxos: FluxoDesenhado[]
  problemas: Problema[]
}

export interface OpcoesDoDesenho {
  /** Mapa juntado: cada entrada num quadro, as referências resolvidas. */
  quadros: boolean
  /** O app do launcher com essa pasta (ou esse nome), para o cartão de referência abrir o mapa dele. */
  appDoRepositorio?: (repositorio: string) => string | null
}

export const chaveDe = (appId: string, id: string) => `${appId}:${id}`
export const chaveDoQuadro = (appId: string) => `quadro:${appId}`

/** O trecho invisível do quadro de um app para um cartão dele (ver `caminhoNoDesenho`): não tem seta. */
export const porDentro = (aresta: string) => aresta.startsWith('dentro:')

/** A folga em volta do conteúdo de cada quadro e a faixa do título, em cima dele. */
export const FOLGA_DO_QUADRO = 32
export const FAIXA_DO_QUADRO = 44

interface Caixa {
  x: number
  y: number
  largura: number
  altura: number
}

// Um componente do desenho e, se é uma referência resolvida, o app para onde ela leva.
interface Peca {
  componente: Componente
  alvo: EntradaDoDesenho | null
}

// Onde chega quem aponta para um componente: a chave, o app em que ela fica e, se a ponta foi para o quadro por
// falta da entrada, o app que não a diz.
interface Destino {
  chave: string
  app: EntradaDoDesenho
  semEntrada?: EntradaDoDesenho
}

// Uma seta antes de sair a repetida: o app do mapa dela, o app de cujo quadro ela sai (quando sai de uma
// referência resolvida) e o aviso da entrada que falta, que só entra se a seta ficar. O aviso é do app que não diz a
// entrada: é o mapa dele que precisa mudar.
interface Montada {
  seta: SetaDesenhada
  entrada: EntradaDoDesenho
  saida: EntradaDoDesenho | null
  aviso?: { app: EntradaDoDesenho; texto: string }
}

const centro = (c: Caixa) => ({ x: c.x + c.largura / 2, y: c.y + c.altura / 2 })

// O menor retângulo que cobre as caixas; null sem nenhuma.
function cobrir(caixas: Caixa[]): Caixa | null {
  if (caixas.length === 0) return null
  const x = Math.min(...caixas.map((c) => c.x))
  const y = Math.min(...caixas.map((c) => c.y))
  const largura = Math.max(...caixas.map((c) => c.x + c.largura)) - x
  const altura = Math.max(...caixas.map((c) => c.y + c.altura)) - y
  return { x, y, largura, altura }
}

// Os trechos que saem do nó por essas arestas, andando nos dois sentidos, na ordem delas.
function trechosDe(no: string, arestas: Aresta[]): Trecho[] {
  const trechos: Trecho[] = []
  for (const a of arestas) {
    if (a.de === no) trechos.push({ aresta: a.chave, de: a.de, para: a.para, volta: false })
    else if (a.para === no) trechos.push({ aresta: a.chave, de: a.para, para: a.de, volta: true })
  }
  return trechos
}

/**
 * O caminho de um passo do fluxo ao seguinte. Primeiro só pelas setas. Se elas não bastam e há quadros, também
 * pelas ligações invisíveis entre cada quadro e os cartões do app dele (o quadro representa o app inteiro: entra e
 * sai por qualquer cartão), com a chave `dentro:${quadro}:${cartao}`. Duas invisíveis seguidas não valem, para não
 * cortar caminho por dentro do app (cartão → quadro → cartão). O canvas pula a viagem nos trechos `dentro:`.
 */
export function caminhoNoDesenho(desenho: Desenho, de: string, para: string): Trecho[] | null {
  const setas = desenho.setas.map((s) => ({ chave: s.chave, de: s.de, para: s.para }))
  const pelasSetas = caminho(setas, de, para)
  if (pelasSetas || desenho.quadros.length === 0) return pelasSetas
  const invisiveis = desenho.quadros.flatMap((q) =>
    desenho.cartoes
      .filter((c) => c.appId === q.appId)
      .map((c) => ({ chave: `dentro:${q.chave}:${c.chave}`, de: q.chave, para: c.chave })),
  )
  // Busca em largura em que o estado é o nó e se chegou nele por uma invisível; no empate, as setas vêm antes.
  const estado = (no: string, invisivel: boolean) => `${invisivel ? 1 : 0}${no}`
  const vistos = new Set([estado(de, false)])
  const fila: { no: string; invisivel: boolean; trechos: Trecho[] }[] = [{ no: de, invisivel: false, trechos: [] }]
  for (let i = 0; i < fila.length; i++) {
    const atual = fila[i]!
    const seguintes = [
      ...trechosDe(atual.no, setas).map((trecho) => ({ trecho, invisivel: false })),
      ...(atual.invisivel ? [] : trechosDe(atual.no, invisiveis).map((trecho) => ({ trecho, invisivel: true }))),
    ]
    for (const { trecho, invisivel } of seguintes) {
      if (vistos.has(estado(trecho.para, invisivel))) continue
      vistos.add(estado(trecho.para, invisivel))
      const trechos = [...atual.trechos, trecho]
      if (trecho.para === para) return trechos
      fila.push({ no: trecho.para, invisivel, trechos })
    }
  }
  return null
}

export function desenhar(entradas: EntradaDoDesenho[], opcoes: OpcoesDoDesenho): Desenho {
  const juntar = opcoes.quadros
  const desenho: Desenho = { cartoes: [], zonas: [], quadros: [], setas: [], fluxos: [], problemas: [] }

  // Com quadros, o problema é do app cujo mapa precisa mudar: leva o nome dele na frente e o id dele. O mesmo texto
  // entra uma vez só: o fluxo que um segue expande também é expandido sozinho, e os avisos dele voltariam.
  const ditos = new Set<string>()
  const anotar = (entrada: EntradaDoDesenho, { tipo, texto }: Problema) => {
    const completo = juntar ? `${entrada.nome}: ${texto}` : texto
    if (ditos.has(completo)) return
    ditos.add(completo)
    desenho.problemas.push(juntar ? { tipo, texto: completo, appId: entrada.appId } : { tipo, texto: completo })
  }
  const avisar = (entrada: EntradaDoDesenho, texto: string) => anotar(entrada, { tipo: 'aviso', texto })

  // O outro app do desenho que o repositório indica: pela pasta e, senão, pelo nome. Só no mapa juntado.
  const alvoDe = (de: EntradaDoDesenho, repositorio: string) => {
    const chave = chaveDoNome(repositorio)
    if (!juntar || !chave) return null
    const outras = entradas.filter((e) => e !== de)
    const pelaPasta = outras.find((e) => chaveDoNome(e.repositorio) === chave)
    return pelaPasta ?? outras.find((e) => chaveDoNome(e.nome) === chave) ?? null
  }

  const pecas = new Map<string, Peca>()
  for (const entrada of entradas) {
    for (const componente of entrada.mapa?.componentes ?? []) {
      const alvo = componente.repositorio === undefined ? null : alvoDe(entrada, componente.repositorio)
      pecas.set(chaveDe(entrada.appId, componente.id), { componente, alvo })
    }
  }
  const peca = (entrada: EntradaDoDesenho, id: string) => pecas.get(chaveDe(entrada.appId, id))!

  // A referência resolvida some: quem apontava para ela chega na entrada do outro mapa (que pode ser outra
  // referência, e aí segue adiante) ou, sem entrada ou sem mapa, no quadro do outro app.
  const destino = (entrada: EntradaDoDesenho, id: string, vistas = new Set<string>()): Destino => {
    const chave = chaveDe(entrada.appId, id)
    const { alvo } = pecas.get(chave)!
    if (!alvo) return { chave, app: entrada }
    const quadro = chaveDoQuadro(alvo.appId)
    if (!alvo.mapa) return { chave: quadro, app: alvo }
    if (alvo.mapa.entrada === undefined) return { chave: quadro, app: alvo, semEntrada: alvo }
    if (vistas.has(chave)) return { chave: quadro, app: alvo }
    vistas.add(chave)
    return destino(alvo, alvo.mapa.entrada, vistas)
  }

  // A ordem dos quadros segue o sentido das setas: quem chama vem antes (à esquerda). A seta que chega no cartão da
  // referência é este app chamando o outro, e também o app onde a chamada chega (a borda de um terceiro, que é a
  // entrada do outro); a que só sai dele é o outro chamando este (o back com o cartão do front). Sem seta, o cartão
  // conta como chamada de quem o tem.
  const aponta: Apontadas<EntradaDoDesenho> = new Map(entradas.map((e) => [e, new Set<EntradaDoDesenho>()]))
  for (const entrada of entradas) {
    const ligacoes = entrada.mapa?.ligacoes ?? []
    for (const componente of entrada.mapa?.componentes ?? []) {
      const { alvo } = peca(entrada, componente.id)
      if (!alvo) continue
      if (!ligacoes.some((l) => l.para === componente.id) && ligacoes.some((l) => l.de === componente.id)) {
        aponta.get(alvo)!.add(entrada)
        continue
      }
      aponta.get(entrada)!.add(alvo)
      const chegada = destino(entrada, componente.id).app
      if (chegada !== entrada) aponta.get(entrada)!.add(chegada)
    }
  }
  const ordem = juntar ? ordenar(entradas, aponta) : entradas

  // Os quadros lado a lado e o conteúdo de cada um, deslocado para dentro dele. Sem quadros, as posições da grade.
  const centros = new Map<string, { x: number; y: number }>()
  const nomes = new Map<string, string>()
  let cursor = 0
  for (const entrada of ordem) {
    const layout = entrada.mapa ? posicionar(entrada.mapa) : null
    for (const problema of layout?.problemas ?? []) anotar(entrada, problema)
    // Só o que fica desenhado: sem o cartão da referência resolvida; cada zona com a caixa dos cartões que ficam
    // (a que perdeu um encolhe, sem o buraco; a que ficou sem nenhum sai).
    const cartoes = (layout?.componentes ?? []).filter((p) => !peca(entrada, p.componente.id).alvo)
    const caixas = (entrada.mapa?.zonas ?? []).flatMap((zona) => {
      const celulas = cartoes.filter((p) => p.componente.zona === zona.id)
      return celulas.length > 0 ? [caixaDaZona(zona, celulas)] : []
    })
    let dx = 0
    let dy = 0
    if (juntar) {
      // Sem nada dentro (sem mapa, ou sem cartão nem zona), o quadro fica do tamanho de um cartão.
      const ocupadas = [...cartoes.map(({ x, y }) => ({ x, y, ...CARTAO })), ...caixas]
      const conteudo = cobrir(ocupadas) ?? { x: 0, y: 0, ...CARTAO }
      const quadro: QuadroDesenhado = {
        chave: chaveDoQuadro(entrada.appId),
        appId: entrada.appId,
        nome: entrada.nome,
        local: entrada.local,
        x: cursor,
        y: 0,
        largura: conteudo.largura + 2 * FOLGA_DO_QUADRO,
        altura: FAIXA_DO_QUADRO + conteudo.altura + 2 * FOLGA_DO_QUADRO,
        vazio: !entrada.mapa,
      }
      desenho.quadros.push(quadro)
      centros.set(quadro.chave, centro(quadro))
      nomes.set(quadro.chave, entrada.nome)
      dx = cursor + FOLGA_DO_QUADRO - conteudo.x
      dy = FAIXA_DO_QUADRO + FOLGA_DO_QUADRO - conteudo.y
      cursor += quadro.largura + PASSO.x
    }
    for (const { componente, x, y } of cartoes) {
      const chave = chaveDe(entrada.appId, componente.id)
      const cartao: CartaoDesenhado = { chave, appId: entrada.appId, componente, x: x + dx, y: y + dy }
      if (componente.repositorio !== undefined) {
        const appId = opcoes.appDoRepositorio?.(componente.repositorio) ?? null
        cartao.referencia = { repositorio: componente.repositorio, appId }
      }
      desenho.cartoes.push(cartao)
      centros.set(chave, centro({ x: cartao.x, y: cartao.y, ...CARTAO }))
      nomes.set(chave, componente.nome)
    }
    for (const { zona, x, y, largura, altura } of caixas) {
      const chave = `zona:${entrada.appId}:${zona.id}`
      desenho.zonas.push({ chave, appId: entrada.appId, zona, x: x + dx, y: y + dy, largura, altura })
    }
  }

  // As setas. A ponta que chega numa referência resolvida vai para o destino dela; a que sai dela sai do quadro
  // do outro app, sem aviso (a entrada é por onde a requisição entra no app, não por onde sai). Ficam de fora a
  // seta com as duas pontas na mesma chave e a que sai do quadro de um app e chega nele mesmo.
  const montadas: Montada[] = []
  for (const entrada of ordem) {
    for (const [i, ligacao] of (entrada.mapa?.ligacoes ?? []).entries()) {
      const { componente: origem, alvo: saida } = peca(entrada, ligacao.de)
      const de = saida ? chaveDoQuadro(saida.appId) : chaveDe(entrada.appId, ligacao.de)
      const para = destino(entrada, ligacao.para)
      if (de === para.chave || saida === para.app) continue
      const seta: SetaDesenhada = {
        chave: `seta:${entrada.appId}:${i}`,
        de,
        para: para.chave,
        ...lados(centros.get(de)!, centros.get(para.chave)!),
      }
      if (ligacao.rotulo !== undefined) seta.rotulo = ligacao.rotulo
      if (ligacao.tracejada) seta.tracejada = true
      const texto = `O mapa não diz a entrada: a seta de ${origem.nome}, de ${entrada.nome}, chega no quadro`
      montadas.push({ seta, entrada, saida, ...(para.semEntrada && { aviso: { app: para.semEntrada, texto } }) })
    }
  }
  // A seta que sai do quadro de um app fica de fora quando outra já faz o mesmo caminho: uma que sai de um cartão
  // dele, ou uma anterior que sai do mesmo quadro, para o mesmo lugar.
  for (const [i, { seta, saida, aviso }] of montadas.entries()) {
    const repete = (m: Montada, j: number) =>
      m.seta.para === seta.para && (m.saida ? m.saida === saida && j < i : m.entrada === saida)
    if (saida && montadas.some(repete)) continue
    desenho.setas.push(seta)
    if (aviso) avisar(aviso.app, aviso.texto)
  }

  // O passo numa referência resolvida dá lugar aos passos do fluxo que ele segue, no outro mapa, expandidos do
  // mesmo jeito (a pilha corta o ciclo). Numa referência que fica como cartão, o texto diz onde o fluxo continua.
  const expandir = (entrada: EntradaDoDesenho, fluxo: Fluxo, pilha: string[]): PassoDesenhado[] => {
    const dentro = [...pilha, chaveDe(entrada.appId, fluxo.id)]
    const passos: PassoDesenhado[] = []
    for (const passo of fluxo.passos) {
      const { componente, alvo } = peca(entrada, passo.em)
      if (!alvo) {
        const continua = passo.segue !== undefined && componente.repositorio !== undefined
        const texto = continua ? `${passo.texto} Continua no mapa de ${componente.repositorio}.` : passo.texto
        passos.push({ em: chaveDe(entrada.appId, passo.em), texto })
        continue
      }
      if (passo.segue !== undefined && alvo.mapa) {
        const seguido = alvo.mapa.fluxos.find((f) => f.id === passo.segue)
        if (seguido && !dentro.includes(chaveDe(alvo.appId, seguido.id))) {
          passos.push(...expandir(alvo, seguido, dentro))
          continue
        }
        if (seguido) avisar(alvo, `O fluxo ${seguido.nome} volta para ele mesmo pelo segue`)
        else avisar(entrada, `O fluxo ${fluxo.nome} segue "${passo.segue}", que não existe no mapa de ${alvo.nome}`)
      }
      // Sem segue, sem o fluxo citado, no ciclo ou sem mapa no outro app (aí sem aviso: o quadro vazio já diz),
      // o passo fica, na entrada do outro mapa ou no quadro dele.
      passos.push({ em: destino(entrada, passo.em).chave, texto: passo.texto })
    }
    return passos
  }

  // Os fluxos, e o aviso de cada passo a que não se chega a partir do anterior (pelas setas e, se elas não
  // bastam, pelos quadros).
  for (const entrada of ordem) {
    for (const fluxo of entrada.mapa?.fluxos ?? []) {
      const passos = expandir(entrada, fluxo, [])
      const nome = juntar ? `${entrada.nome} · ${fluxo.nome}` : fluxo.nome
      desenho.fluxos.push({ chave: chaveDe(entrada.appId, fluxo.id), appId: entrada.appId, nome, passos })
      for (let i = 1; i < passos.length; i++) {
        const de = passos[i - 1]!.em
        const para = passos[i]!.em
        if (caminhoNoDesenho(desenho, de, para)) continue
        avisar(entrada, `No fluxo ${fluxo.nome}, não há caminho de ${nomes.get(de)} até ${nomes.get(para)}`)
      }
    }
  }

  return desenho
}
