import { describe, expect, it } from 'vitest'
import skill from '../../../claude-code/vlauncher-arquitetura/SKILL.md?raw'
import { lerMapa } from './conferir'
import { desenhar, type EntradaDoDesenho } from './desenho'
import type { Mapa } from './formato'
import { ICONES } from './icones'

const texto = skill.replace(/\r\n/g, '\n')

// A skill que ensina o Claude Code a desenhar o mapa traz a mesma lista de ícones que o canvas conhece: um
// nome que só a skill tivesse viraria a caixa no desenho, e um que só o canvas tivesse nunca seria usado.
describe('a skill vlauncher-arquitetura', () => {
  it('lista os mesmos ícones do canvas', () => {
    const inicio = texto.indexOf('\n## Os ícones\n')
    expect(inicio, 'a seção "## Os ícones" da skill').toBeGreaterThan(-1)
    const fim = texto.indexOf('\n## ', inicio + 1)
    const secao = texto.slice(inicio, fim === -1 ? undefined : fim)
    const nomes = [...secao.matchAll(/`([^`]+)`/g)].map((m) => m[1]!)
    expect([...new Set(nomes)].sort()).toEqual(Object.keys(ICONES).sort())
  })
})

// Os exemplos da skill são o que o Claude Code copia: cada bloco ```json passa no conferir e no desenhar sem erro
// nem aviso, como o canvas e o `vl arquitetura --validar` o leriam.
const blocos = [...texto.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!)

const entradaDe = (app: string, mapa: Mapa | null): EntradaDoDesenho => ({
  appId: app,
  nome: app,
  local: 'pasta principal',
  repositorio: app,
  mapa,
})

// O bloco com `repositorio` é um trecho de propósito: o mapa do loja-front, que só faz sentido com o da loja-api, e
// a skill descreve a loja-api em uma frase ("entrada": "nginx" e o fluxo criar-pedido, com Nginx, API e Postgres),
// sem o mapa dela. Sozinho, ele passa como os outros; o segue e a referência só se conferem no mapa juntado, com o
// mapa mínimo da loja-api que a frase descreve.
const ehOTrecho = (fonte: string) => fonte.includes('"repositorio"')

const MAPA_DA_LOJA_API: Mapa = {
  versao: 1,
  entrada: 'nginx',
  zonas: [],
  componentes: [
    { id: 'nginx', nome: 'Nginx', coluna: 0, linha: 0 },
    { id: 'api', nome: 'API', coluna: 1, linha: 0 },
    { id: 'postgres', nome: 'Postgres', coluna: 2, linha: 0 },
  ],
  ligacoes: [
    { de: 'nginx', para: 'api' },
    { de: 'api', para: 'postgres' },
  ],
  fluxos: [
    {
      id: 'criar-pedido',
      nome: 'Criar o pedido',
      passos: [
        { em: 'nginx', texto: 'O Nginx recebe o pedido.' },
        { em: 'api', texto: 'A API grava o pedido.' },
        { em: 'postgres', texto: 'O pedido fica no Postgres.' },
      ],
    },
  ],
}

describe('os exemplos da skill', () => {
  it('são o mapa inteiro e o trecho do loja-front', () => {
    // Um bloco novo entra nos testes abaixo sozinho; se for outro trecho, diga aqui qual é e por quê.
    expect(blocos).toHaveLength(2)
    expect(blocos.filter(ehOTrecho)).toHaveLength(1)
  })

  it.each(blocos.map((fonte, i) => ({ n: i + 1, fonte })))('o bloco $n passa no lerMapa e no desenhar sem problemas', ({ fonte }) => {
    const { mapa, problemas } = lerMapa(fonte)
    expect(problemas).toEqual([])
    expect(mapa).not.toBeNull()
    expect(desenhar([entradaDe('exemplo', mapa)], { quadros: false }).problemas).toEqual([])
  })

  it('o trecho do loja-front, junto com a loja-api, segue pela entrada dela sem problemas', () => {
    const { mapa } = lerMapa(blocos.find(ehOTrecho)!)
    // Sozinho, o passo com segue fica no cartão de referência e diz onde o fluxo continua.
    const sozinho = desenhar([entradaDe('loja-front', mapa)], { quadros: false })
    expect(sozinho.fluxos[0]?.passos[1]).toEqual({ em: 'loja-front:api', texto: 'O pedido vai para a API. Continua no mapa de loja-api.' })

    const juntos = desenhar([entradaDe('loja-front', mapa), entradaDe('loja-api', MAPA_DA_LOJA_API)], { quadros: true })
    expect(juntos.problemas).toEqual([])
    expect(juntos.fluxos.find((f) => f.chave === 'loja-front:comprar')?.passos.map((p) => p.em)).toEqual([
      'loja-front:navegador',
      'loja-api:nginx',
      'loja-api:api',
      'loja-api:postgres',
      'loja-front:navegador',
    ])
  })
})
