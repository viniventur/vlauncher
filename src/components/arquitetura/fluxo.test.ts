import { describe, expect, it } from 'vitest'
import { desenhar, type EntradaDoDesenho, type FluxoDesenhado } from '../../lib/arquitetura/desenho'
import { MAPA_DA_API, MAPA_DA_LOJA } from '../../lib/arquitetura/exemplos'
import type { Mapa } from '../../lib/arquitetura/formato'
import { CARTAO } from '../../lib/arquitetura/grade'
import {
  acabou,
  acaoDaTecla,
  acaoDoMeio,
  cartoesDoFluxo,
  chaveDaProvisoria,
  destaqueDoFluxo,
  pausadoNoPasso,
  pousoDoPasso,
  reduzirFluxo,
  viagemDoPasso,
  type AcaoDoFluxo,
  type EstadoDoFluxo,
} from './fluxo'

const loja: EntradaDoDesenho = { appId: 'a1', nome: 'loja-online', local: 'main', repositorio: 'loja-online', mapa: MAPA_DA_LOJA }
const api: EntradaDoDesenho = { appId: 'a2', nome: 'api-pagamentos', local: 'main', repositorio: 'api-pagamentos', mapa: MAPA_DA_API }
const soAApi = () => desenhar([api], { quadros: false })
const fluxoDe = (desenho: ReturnType<typeof soAApi>, chave: string) => desenho.fluxos.find((f) => f.chave === chave)!

/** Aplica as ações em ordem, a partir do estado dado. */
const aplicar = (estado: EstadoDoFluxo | null, ...acoes: AcaoDoFluxo[]) => acoes.reduce(reduzirFluxo, estado)
const escolhido = (total = 5) => reduzirFluxo(null, { tipo: 'escolher', chave: 'a2:cobrar', total })!

describe('a máquina de estados do fluxo', () => {
  it('escolher entra no primeiro passo, andando e sem viagem', () => {
    expect(escolhido()).toEqual({ chave: 'a2:cobrar', passo: 0, viajando: false, pausado: false, segurando: false })
    // Escolher de novo (outro fluxo, ou o mesmo) começa do zero.
    const noMeio = aplicar(escolhido(), { tipo: 'proximo', total: 5 }, { tipo: 'pausar' })
    expect(reduzirFluxo(noMeio, { tipo: 'escolher', chave: 'a2:estornar', total: 5 })).toMatchObject({ chave: 'a2:estornar', passo: 0, pausado: false })
  })

  it('um fluxo sem passos não entra', () => {
    expect(reduzirFluxo(null, { tipo: 'escolher', chave: 'a2:vazio', total: 0 })).toBeNull()
  })

  it('avançar sozinho viaja até o próximo passo, e chegar acende o cartão', () => {
    const indo = reduzirFluxo(escolhido(), { tipo: 'avancar', total: 5 })
    expect(indo).toMatchObject({ passo: 1, viajando: true })
    expect(reduzirFluxo(indo, { tipo: 'chegar' })).toMatchObject({ passo: 1, viajando: false })
  })

  it('não avança viajando, pausado, segurado nem no último passo', () => {
    const indo = aplicar(escolhido(), { tipo: 'avancar', total: 5 })
    expect(reduzirFluxo(indo, { tipo: 'avancar', total: 5 })).toBe(indo)
    const pausado = aplicar(escolhido(), { tipo: 'pausar' })
    expect(reduzirFluxo(pausado, { tipo: 'avancar', total: 5 })).toBe(pausado)
    const segurado = aplicar(escolhido(), { tipo: 'segurar' })
    expect(reduzirFluxo(segurado, { tipo: 'avancar', total: 5 })).toBe(segurado)
    const noFim = aplicar(escolhido(2), { tipo: 'proximo', total: 2 })
    expect(reduzirFluxo(noFim, { tipo: 'avancar', total: 2 })).toBe(noFim)
  })

  it('chegar sem viagem não muda nada', () => {
    const parado = escolhido()
    expect(reduzirFluxo(parado, { tipo: 'chegar' })).toBe(parado)
  })

  it('à mão, anda um passo sem viagem, mesmo no meio de uma, e para nas pontas', () => {
    const indo = aplicar(escolhido(), { tipo: 'avancar', total: 5 })
    expect(reduzirFluxo(indo, { tipo: 'proximo', total: 5 })).toMatchObject({ passo: 2, viajando: false })
    expect(reduzirFluxo(indo, { tipo: 'anterior', total: 5 })).toMatchObject({ passo: 0, viajando: false })
    const inicio = escolhido()
    expect(reduzirFluxo(inicio, { tipo: 'anterior', total: 5 })).toBe(inicio)
    const noFim = aplicar(escolhido(2), { tipo: 'proximo', total: 2 })
    expect(noFim).toMatchObject({ passo: 1, viajando: false })
    expect(reduzirFluxo(noFim, { tipo: 'proximo', total: 2 })).toBe(noFim)
    // Viajando até o último, o → termina a viagem ali.
    const indoAoFim = aplicar(escolhido(2), { tipo: 'avancar', total: 2 })
    expect(reduzirFluxo(indoAoFim, { tipo: 'proximo', total: 2 })).toMatchObject({ passo: 1, viajando: false })
  })

  it('o passo guardado além do fim volta para o último ao andar, e o ◀ age no primeiro toque', () => {
    // O `?passo=99` (ou o arquivo que encolheu para 5 passos): o ← vai do último (o 5) ao 4.
    const alem = pausadoNoPasso('a2:cobrar', 98)
    expect(reduzirFluxo(alem, { tipo: 'anterior', total: 5 })).toMatchObject({ passo: 3, pausado: true })
    // O → e o avançar sozinho ficam no último, já limitado.
    expect(reduzirFluxo(alem, { tipo: 'proximo', total: 5 })).toMatchObject({ passo: 4 })
    expect(reduzirFluxo({ ...alem, pausado: false, viajando: true }, { tipo: 'avancar', total: 5 })).toMatchObject({ passo: 4, viajando: false })
    // Dentro do fluxo, nada muda.
    const noMeio = pausadoNoPasso('a2:cobrar', 2)
    expect(reduzirFluxo(noMeio, { tipo: 'proximo', total: 5 })).toMatchObject({ passo: 3 })
  })

  it('andar à mão não tira a pausa', () => {
    const pausado = aplicar(escolhido(), { tipo: 'pausar' }, { tipo: 'proximo', total: 5 })
    expect(pausado).toMatchObject({ passo: 1, pausado: true })
  })

  it('pausa e continua; segura e solta', () => {
    const pausado = aplicar(escolhido(), { tipo: 'pausar' })
    expect(pausado).toMatchObject({ pausado: true })
    expect(reduzirFluxo(pausado, { tipo: 'pausar' })).toBe(pausado)
    expect(reduzirFluxo(pausado, { tipo: 'continuar' })).toMatchObject({ pausado: false })
    const segurado = aplicar(escolhido(), { tipo: 'segurar' })
    expect(segurado).toMatchObject({ segurando: true, pausado: false })
    expect(reduzirFluxo(segurado, { tipo: 'soltar' })).toMatchObject({ segurando: false })
  })

  it('acaba ao chegar no último passo, e ver de novo volta ao primeiro, andando', () => {
    const indoAoFim = aplicar(escolhido(2), { tipo: 'avancar', total: 2 })
    expect(acabou(indoAoFim!, 2)).toBe(false)
    const noFim = reduzirFluxo(indoAoFim, { tipo: 'chegar' })!
    expect(acabou(noFim, 2)).toBe(true)
    const pausadoNoFim = reduzirFluxo(noFim, { tipo: 'pausar' })
    expect(reduzirFluxo(pausadoNoFim, { tipo: 'verDeNovo' })).toMatchObject({ passo: 0, viajando: false, pausado: false })
    // Um fluxo de um passo só já começa no fim.
    expect(acabou(escolhido(1), 1)).toBe(true)
  })

  it('sair deixa o modo fluxo; sem fluxo, nada acontece', () => {
    expect(reduzirFluxo(escolhido(), { tipo: 'sair' })).toBeNull()
    expect(reduzirFluxo(null, { tipo: 'avancar', total: 5 })).toBeNull()
    expect(reduzirFluxo(null, { tipo: 'pausar' })).toBeNull()
  })

  it('o modo de exemplo abre pausado no passo pedido', () => {
    expect(pausadoNoPasso('a1:comprar', 3)).toEqual({ chave: 'a1:comprar', passo: 3, viajando: false, pausado: true, segurando: false })
    expect(pausadoNoPasso('a1:comprar', -1).passo).toBe(0)
  })
})

describe('o botão do meio e as teclas', () => {
  it('o botão do meio pausa, continua e, no fim, vê de novo', () => {
    expect(acaoDoMeio(escolhido(), 5)).toEqual({ tipo: 'pausar' })
    expect(acaoDoMeio(aplicar(escolhido(), { tipo: 'pausar' })!, 5)).toEqual({ tipo: 'continuar' })
    expect(acaoDoMeio(aplicar(escolhido(2), { tipo: 'proximo', total: 2 })!, 2)).toEqual({ tipo: 'verDeNovo' })
  })

  it('o espaço é o botão do meio; as setas andam um passo; as outras teclas, nada', () => {
    expect(acaoDaTecla(' ', escolhido(), 5)).toEqual({ tipo: 'pausar' })
    expect(acaoDaTecla('ArrowRight', escolhido(), 5)).toEqual({ tipo: 'proximo', total: 5 })
    expect(acaoDaTecla('ArrowLeft', escolhido(), 5)).toEqual({ tipo: 'anterior', total: 5 })
    expect(acaoDaTecla('Enter', escolhido(), 5)).toBeNull()
    expect(acaoDaTecla('Escape', escolhido(), 5)).toBeNull()
  })
})

describe('a viagem de cada passo', () => {
  it('o primeiro passo não viaja', () => {
    const d = soAApi()
    expect(viagemDoPasso(d, fluxoDe(d, 'a2:cobrar'), 0)).toEqual({ trechos: [], provisoria: null })
  })

  it('anda pelas setas, contra a seta quando é a resposta voltando', () => {
    const d = soAApi()
    // Do Redis ao gateway: volta do Redis para a API e segue para o gateway.
    expect(viagemDoPasso(d, fluxoDe(d, 'a2:cobrar'), 3)).toEqual({
      trechos: [
        { seta: 'seta:a2:1', de: 'a2:redis', para: 'a2:api', volta: true },
        { seta: 'seta:a2:3', de: 'a2:api', para: 'a2:gateway', volta: false },
      ],
      provisoria: null,
    })
  })

  it('no mapa juntado, a compra atravessa do front para a API e volta', () => {
    const d = desenhar([loja, api], { quadros: true })
    const compra = fluxoDe(d, 'a1:comprar')
    expect(viagemDoPasso(d, compra, 1).trechos.map((t) => [t.seta, t.volta])).toEqual([['seta:a1:2', false]])
    // Do Postgres de volta ao navegador: pela API, pelo Nginx e pela seta da loja, tudo contra a seta.
    expect(viagemDoPasso(d, compra, 6).trechos.map((t) => [t.seta, t.volta])).toEqual([
      ['seta:a2:2', true],
      ['seta:a2:0', true],
      ['seta:a1:2', true],
    ])
  })

  it('a passagem do quadro para um cartão dele não tem seta: a bolinha pula', () => {
    // A API sem entrada: a seta da loja chega no quadro dela, e do quadro a bolinha pula para o Nginx.
    const semEntrada: Mapa = { ...MAPA_DA_API, entrada: undefined }
    const d = desenhar([loja, { ...api, mapa: semEntrada }], { quadros: true })
    const viagem = viagemDoPasso(d, fluxoDe(d, 'a1:comprar'), 1)
    expect(viagem.trechos).toEqual([
      { seta: 'seta:a1:2', de: 'a1:navegador', para: 'quadro:a2', volta: false },
      { seta: null, de: 'quadro:a2', para: 'a2:nginx', volta: false },
    ])
    expect(viagem.provisoria).toBeNull()
  })

  it('sem caminho, uma seta provisória tracejada do cartão anterior ao atual', () => {
    const ilha: Mapa = {
      ...MAPA_DA_API,
      componentes: [...MAPA_DA_API.componentes, { id: 'ilha', nome: 'Ilha', coluna: 3, linha: 2 }],
      fluxos: [
        {
          id: 'pular',
          nome: 'Pular',
          passos: [
            { em: 'fila', texto: 'A fila.' },
            { em: 'ilha', texto: 'A ilha, sem seta até ela.' },
          ],
        },
      ],
    }
    const d = desenhar([{ ...api, mapa: ilha }], { quadros: false })
    const viagem = viagemDoPasso(d, fluxoDe(d, 'a2:pular'), 1)
    const chave = chaveDaProvisoria('a2:pular', 1)
    expect(chave).toBe('provisoria:a2:pular:1')
    // A fila (coluna 2) e a ilha (coluna 3), na mesma linha: sai pela direita e chega pela esquerda.
    expect(viagem.provisoria).toEqual({ chave, de: 'a2:fila', para: 'a2:ilha', tracejada: true, saida: 'right', entrada: 'left' })
    expect(viagem.trechos).toEqual([{ seta: chave, de: 'a2:fila', para: 'a2:ilha', volta: false }])
  })

  it('o mesmo cartão duas vezes seguidas não viaja', () => {
    const repete: FluxoDesenhado = {
      chave: 'a2:repete',
      appId: 'a2',
      nome: 'Repete',
      passos: [
        { em: 'a2:api', texto: 'Um.' },
        { em: 'a2:api', texto: 'Dois.' },
      ],
    }
    expect(viagemDoPasso(soAApi(), repete, 1)).toEqual({ trechos: [], provisoria: null })
  })
})

describe('os cartões do fluxo, o pouso da bolinha e o destaque', () => {
  it('os cartões do fluxo são os passos e os que ficam no caminho', () => {
    const d = soAApi()
    const cartoes = cartoesDoFluxo(d, fluxoDe(d, 'a2:cobrar'))
    expect([...cartoes].sort()).toEqual(['a2:api', 'a2:gateway', 'a2:nginx', 'a2:postgres', 'a2:redis'])
    // O estorno passa pela fila; a cobrança, não.
    expect(cartoesDoFluxo(d, fluxoDe(d, 'a2:estornar')).has('a2:fila')).toBe(true)
    expect(cartoes.has('a2:fila')).toBe(false)
  })

  it('a bolinha para onde chegou e, no primeiro passo, de onde vai sair', () => {
    const d = soAApi()
    const cobrar = fluxoDe(d, 'a2:cobrar')
    const nginx = d.cartoes.find((c) => c.chave === 'a2:nginx')!
    // No Nginx, antes de sair pela seta até a API (o começo dela).
    expect(pousoDoPasso(d, cobrar, 0)).toEqual({
      pontas: [{ seta: 'seta:a2:0', distancia: '0%' }],
      ponto: { x: nginx.x + CARTAO.largura / 2, y: nginx.y },
    })
    // No gateway, onde a seta da API chega (o fim dela), que é também de onde a resposta sai de volta: uma vez só.
    expect(pousoDoPasso(d, cobrar, 3).pontas).toEqual([{ seta: 'seta:a2:3', distancia: '100%' }])
    // Na API, chegando pelo fim da seta do Nginx; a saída para o Redis fica como segunda opção.
    expect(pousoDoPasso(d, cobrar, 1).pontas).toEqual([
      { seta: 'seta:a2:0', distancia: '100%' },
      { seta: 'seta:a2:1', distancia: '0%' },
    ])
    // No Redis, chegando pela seta da API (o fim); no último passo, sem saída.
    expect(pousoDoPasso(d, cobrar, 2).pontas[0]).toEqual({ seta: 'seta:a2:1', distancia: '100%' })
    expect(pousoDoPasso(d, cobrar, 4).pontas).toEqual([{ seta: 'seta:a2:2', distancia: '100%' }])
  })

  it('a resposta voltando para no começo da seta', () => {
    const d = soAApi()
    // Consultar: do Postgres de volta ao Nginx, contra as setas; para no começo da seta Nginx → API.
    expect(pousoDoPasso(d, fluxoDe(d, 'a2:consultar'), 4).pontas).toEqual([{ seta: 'seta:a2:0', distancia: '0%' }])
  })

  it('o destaque acende o cartão do passo e as setas da viagem até ele', () => {
    const d = soAApi()
    const cobrar = fluxoDe(d, 'a2:cobrar')
    const cartoes = cartoesDoFluxo(d, cobrar)
    const viagem = viagemDoPasso(d, cobrar, 3)
    const noGateway: EstadoDoFluxo = { chave: cobrar.chave, passo: 3, viajando: false, pausado: false, segurando: false }
    expect(destaqueDoFluxo(cartoes, cobrar, noGateway, viagem)).toEqual({
      cartoes,
      aceso: 'a2:gateway',
      setas: new Set(['seta:a2:1', 'seta:a2:3']),
    })
    // A caminho do gateway, o cartão aceso ainda é o do Redis.
    expect(destaqueDoFluxo(cartoes, cobrar, { ...noGateway, viajando: true }, viagem).aceso).toBe('a2:redis')
  })

  it('perto de um trecho por dentro do quadro, a bolinha não pousa na borda do quadro', () => {
    // A API sem entrada: a compra chega no Nginx pela seta da loja até o quadro da API e, de lá, por dentro.
    const semEntrada: Mapa = { ...MAPA_DA_API, entrada: undefined }
    const d = desenhar([loja, { ...api, mapa: semEntrada }], { quadros: true })
    const compra = fluxoDe(d, 'a1:comprar')
    expect(compra.passos.map((p) => p.em)).toEqual(['a1:navegador', 'a2:nginx', 'a2:api', 'a2:redis', 'a2:gateway', 'a2:postgres', 'a1:navegador'])
    // No Nginx, a chegada termina por dentro: a bolinha fica onde a seta para a API começa, na borda do Nginx.
    expect(pousoDoPasso(d, compra, 1).pontas).toEqual([{ seta: 'seta:a2:0', distancia: '0%' }])
    // No Postgres, a saída de volta à loja começa por dentro: só a chegada, pela seta da API.
    expect(viagemDoPasso(d, compra, 6).trechos[0]?.seta).toBeNull()
    expect(pousoDoPasso(d, compra, 5).pontas).toEqual([{ seta: 'seta:a2:2', distancia: '100%' }])
    // Sem seta nas duas pontas, o cartão: um fluxo de dois passos que só chega por dentro.
    const soPorDentro: FluxoDesenhado = { ...compra, passos: compra.passos.slice(0, 2) }
    const nginx = d.cartoes.find((c) => c.chave === 'a2:nginx')!
    expect(pousoDoPasso(d, soPorDentro, 1)).toEqual({ pontas: [], ponto: { x: nginx.x + CARTAO.largura / 2, y: nginx.y } })
  })

  it('o passo num quadro pousa na ponta da seta que chega nele', () => {
    // A API sem entrada e a compra sem o segue: o passo da cobrança fica no quadro da API.
    const semEntrada: Mapa = { ...MAPA_DA_API, entrada: undefined }
    const semSegue: Mapa = {
      ...MAPA_DA_LOJA,
      fluxos: MAPA_DA_LOJA.fluxos.map((f) => ({ ...f, passos: f.passos.map((p) => ({ em: p.em, texto: p.texto })) })),
    }
    const d = desenhar([{ ...loja, mapa: semSegue }, { ...api, mapa: semEntrada }], { quadros: true })
    const compra = fluxoDe(d, 'a1:comprar')
    expect(compra.passos.map((p) => p.em)).toEqual(['a1:navegador', 'quadro:a2', 'a1:navegador'])
    expect(pousoDoPasso(d, compra, 1).pontas[0]).toEqual({ seta: 'seta:a1:2', distancia: '100%' })
  })

  it('o trecho por dentro do quadro não acende seta', () => {
    const semEntrada: Mapa = { ...MAPA_DA_API, entrada: undefined }
    const d = desenhar([loja, { ...api, mapa: semEntrada }], { quadros: true })
    const compra = fluxoDe(d, 'a1:comprar')
    const estado: EstadoDoFluxo = { chave: compra.chave, passo: 1, viajando: false, pausado: false, segurando: false }
    expect(destaqueDoFluxo(cartoesDoFluxo(d, compra), compra, estado, viagemDoPasso(d, compra, 1)).setas).toEqual(new Set(['seta:a1:2']))
  })
})
