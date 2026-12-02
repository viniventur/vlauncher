import { describe, expect, it } from 'vitest'
import { desenhar, type EntradaDoDesenho } from '../../lib/arquitetura/desenho'
import { MAPA_DA_API } from '../../lib/arquitetura/exemplos'
import { CARTAO, PASSO, VAO } from '../../lib/arquitetura/grade'
import { ACIMA_DO_TRACO, LARGURA_DO_ROTULO, RAIO_DA_SETA, afastarRotulos, rotulosDoDesenho, tamanhoDoRotulo, type RotuloNoMapa } from './rotulos'

const api: EntradaDoDesenho = { appId: 'a2', nome: 'api-pagamentos', local: 'main', repositorio: 'api-pagamentos', mapa: MAPA_DA_API }
const daApi = () => rotulosDoDesenho(desenhar([api], { quadros: false }))
const doRotulo = (chave: string) => daApi().find((r) => r.chave === chave)!

// O meio de cada coisa na grade: a coluna, o vão depois dela e a linha.
const meioDaColuna = (coluna: number) => coluna * PASSO.x + CARTAO.largura / 2
const meioDoVao = (coluna: number) => coluna * PASSO.x + CARTAO.largura + VAO.x / 2
const meioDaLinha = (linha: number) => linha * PASSO.y + CARTAO.altura / 2

describe('o tamanho da pílula', () => {
  it('cabe no vão entre as colunas, com folga', () => {
    expect(LARGURA_DO_ROTULO).toBe(88)
    expect(LARGURA_DO_ROTULO).toBeLessThan(VAO.x)
  })

  it('o curto fica numa linha, mais estreito que o vão', () => {
    const cache = tamanhoDoRotulo('cache')
    expect(cache.largura).toBeLessThan(LARGURA_DO_ROTULO)
    expect(tamanhoDoRotulo('/api').largura).toBeLessThan(cache.largura)
    expect(tamanhoDoRotulo('a cada 1 h').altura).toBe(cache.altura)
  })

  it('o longo vai para a segunda linha, na largura do vão', () => {
    const longo = tamanhoDoRotulo('sobe o slot ocioso')
    expect(longo.largura).toBe(LARGURA_DO_ROTULO)
    expect(longo.altura).toBeGreaterThan(tamanhoDoRotulo('cache').altura)
    // Passando de duas linhas, as reticências: a pílula não cresce mais.
    expect(tamanhoDoRotulo('sobe o slot ocioso de hora em hora, todo dia')).toEqual(longo)
  })

  it('a palavra sozinha não quebra', () => {
    expect(tamanhoDoRotulo('idempotência').altura).toBe(tamanhoDoRotulo('cache').altura)
  })
})

describe('onde a seta põe o rótulo', () => {
  it('só nas setas com rótulo, na ordem delas', () => {
    // A do api para o postgres (a 2) não tem rótulo.
    expect(daApi().map((r) => r.chave)).toEqual(['seta:a2:0', 'seta:a2:1', 'seta:a2:3', 'seta:a2:4', 'seta:a2:5', 'seta:a2:6', 'seta:a2:7'])
  })

  it('na seta deitada, logo acima do traço, no meio do vão, andando por ele', () => {
    // nginx → api, da coluna 0 para a 1, na linha 1.
    const r = doRotulo('seta:a2:0')
    expect(r).toMatchObject({ eixo: 'x', x: meioDoVao(0), y: meioDaLinha(1) - ACIMA_DO_TRACO - r.altura / 2 })
    expect(r.min).toBeLessThanOrEqual(r.x)
    expect(r.max).toBeGreaterThanOrEqual(r.x)
    expect(r.min - r.largura / 2).toBeGreaterThanOrEqual(CARTAO.largura)
    expect(r.max + r.largura / 2).toBeLessThanOrEqual(PASSO.x)
  })

  it('na que dobra, no meio do trecho de pé, sem passar das curvas', () => {
    // api → fila: sai da coluna 1, na linha 1, e chega na coluna 2, na linha 2; o trecho de pé fica no vão.
    const r = doRotulo('seta:a2:4')
    expect(r).toMatchObject({ eixo: 'y', x: meioDoVao(1), y: (meioDaLinha(1) + meioDaLinha(2)) / 2 })
    expect(r.min - r.altura / 2).toBeGreaterThan(meioDaLinha(1) + RAIO_DA_SETA)
    expect(r.max + r.altura / 2).toBeLessThan(meioDaLinha(2) - RAIO_DA_SETA)
  })

  it('na que sobe, no meio do vão entre as linhas', () => {
    // api → redis, na coluna 1, da linha 1 para a 0.
    const r = doRotulo('seta:a2:1')
    expect(r).toMatchObject({ eixo: 'y', x: meioDaColuna(1), y: PASSO.y - VAO.y / 2 })
    expect(r.min - r.altura / 2).toBeGreaterThan(CARTAO.altura)
    expect(r.max + r.altura / 2).toBeLessThan(PASSO.y)
  })
})

// Um rótulo de 60 × 22 no trecho de pé de uma seta, no meio de um trecho que vai de -100 a 100.
const rotulo = (chave: string, outros: Partial<RotuloNoMapa> = {}): RotuloNoMapa => ({
  chave,
  x: 0,
  y: 0,
  largura: 60,
  altura: 22,
  eixo: 'y',
  min: -100,
  max: 100,
  ...outros,
})

describe('os rótulos que se encostam', () => {
  it('os que não se encostam ficam onde estão', () => {
    expect(afastarRotulos([rotulo('a'), rotulo('b', { y: 40 }), rotulo('c', { x: 80 })]).size).toBe(0)
  })

  it('no trecho de pé, a segunda sobe até ficar livre, e a primeira fica', () => {
    // 22 de altura e 4 de espaço: o centro sobe 26.
    expect(afastarRotulos([rotulo('a'), rotulo('b')])).toEqual(new Map([['b', { x: 0, y: -26 }]]))
  })

  it('desce, se em cima não há lugar no trecho dela', () => {
    expect(afastarRotulos([rotulo('a'), rotulo('b', { min: -10 })])).toEqual(new Map([['b', { x: 0, y: 26 }]]))
  })

  it('vai para o lugar livre mais perto, e não cai em cima de uma terceira', () => {
    // A b sobe; a c, no lugar da a, não sobe (a b está lá) e desce.
    const afastados = afastarRotulos([rotulo('a'), rotulo('b'), rotulo('c', { y: -4 })])
    expect(afastados.get('b')).toEqual({ x: 0, y: -26 })
    expect(afastados.get('c')).toEqual({ x: 0, y: 30 })
  })

  it('na seta deitada, anda pelo vão, para o lado mais perto', () => {
    const primeira = rotulo('a', { eixo: 'x', largura: 40 })
    const segunda = rotulo('b', { eixo: 'x', x: 10 })
    // À direita: 0 + 20 + 4 + 30 = 54, a 44 de onde ela estava (à esquerda, seriam 64).
    expect(afastarRotulos([primeira, segunda])).toEqual(new Map([['b', { x: 44, y: 0 }]]))
  })

  it('sem lugar na seta, fica como está', () => {
    expect(afastarRotulos([rotulo('a'), rotulo('b', { min: -20, max: 20 })]).size).toBe(0)
    // A pílula maior que o trecho não tem para onde ir.
    expect(afastarRotulos([rotulo('a', { eixo: 'x' }), rotulo('b', { eixo: 'x', min: 4, max: -4 })]).size).toBe(0)
  })

  it('no mapa de exemplo, o webhook sai de cima da cobrança, pela linha dela, e os outros ficam', () => {
    const rotulos = daApi()
    const afastados = afastarRotulos(rotulos)
    expect([...afastados.keys()]).toEqual(['seta:a2:7'])
    const webhook = rotulos.find((r) => r.chave === 'seta:a2:7')!
    const cobra = rotulos.find((r) => r.chave === 'seta:a2:3')!
    const { x, y } = afastados.get('seta:a2:7')!
    expect(y).toBe(0)
    // Lado a lado, sem se encostar, e ainda na seta.
    expect(Math.abs(webhook.x + x - cobra.x)).toBeGreaterThanOrEqual((webhook.largura + cobra.largura) / 2 + 4)
    expect(webhook.x + x).toBeGreaterThanOrEqual(webhook.min)
    expect(webhook.x + x).toBeLessThanOrEqual(webhook.max)
  })
})
