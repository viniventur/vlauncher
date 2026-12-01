import { describe, expect, it } from 'vitest'
import { VIAGEM_POR_TRECHO_MS, caminho, tempoNoPasso, type Aresta } from './fluxos'

const a = (chave: string, de: string, para: string): Aresta => ({ chave, de, para })

// navegador → caddy → nginx → api; api → redis, postgres, open-meteo
const grafo: Aresta[] = [
  a('n-c', 'navegador', 'caddy'),
  a('c-x', 'caddy', 'nginx'),
  a('x-a', 'nginx', 'api'),
  a('a-r', 'api', 'redis'),
  a('a-p', 'api', 'postgres'),
  a('a-o', 'api', 'open-meteo'),
]

describe('caminho', () => {
  it('vai do navegador ao nginx passando pelo caddy', () => {
    expect(caminho(grafo, 'navegador', 'nginx')).toEqual([
      { aresta: 'n-c', de: 'navegador', para: 'caddy', volta: false },
      { aresta: 'c-x', de: 'caddy', para: 'nginx', volta: false },
    ])
  })

  it('do redis ao open-meteo volta à api e segue', () => {
    expect(caminho(grafo, 'redis', 'open-meteo')).toEqual([
      { aresta: 'a-r', de: 'redis', para: 'api', volta: true },
      { aresta: 'a-o', de: 'api', para: 'open-meteo', volta: false },
    ])
  })

  it('do postgres ao navegador volta por todos os trechos', () => {
    const t = caminho(grafo, 'postgres', 'navegador')!
    expect(t.map((x) => x.aresta)).toEqual(['a-p', 'x-a', 'c-x', 'n-c'])
    expect(t.every((x) => x.volta)).toBe(true)
  })

  it('no empate escolhe a primeira aresta do arquivo', () => {
    const porB = [a('1', 'inicio', 'b'), a('2', 'inicio', 'c'), a('3', 'b', 'fim'), a('4', 'c', 'fim')]
    expect(caminho(porB, 'inicio', 'fim')!.map((x) => x.aresta)).toEqual(['1', '3'])
    const porC = [a('2', 'inicio', 'c'), a('1', 'inicio', 'b'), a('4', 'c', 'fim'), a('3', 'b', 'fim')]
    expect(caminho(porC, 'inicio', 'fim')!.map((x) => x.aresta)).toEqual(['2', '4'])
  })

  it('dá null quando não há caminho', () => {
    expect(caminho([...grafo, a('z', 'sozinho', 'outro')], 'navegador', 'sozinho')).toBeNull()
  })

  it('dá [] para o mesmo componente', () => {
    expect(caminho(grafo, 'api', 'api')).toEqual([])
  })
})

describe('tempoNoPasso', () => {
  it('tem um piso de 2500 ms', () => {
    expect(tempoNoPasso('')).toBe(2500)
    expect(tempoNoPasso('curto')).toBe(2500)
  })

  it('soma 45 ms por caractere acima do piso', () => {
    expect(tempoNoPasso('x'.repeat(100))).toBe(1500 + 45 * 100)
  })

  it('a viagem de cada trecho dura 500 ms', () => {
    expect(VIAGEM_POR_TRECHO_MS).toBe(500)
  })
})
