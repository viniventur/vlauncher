import { describe, expect, it } from 'vitest'
import type { Componente, Mapa } from './formato'
import { CARTAO, FOLGA_DA_ZONA, PASSO, caixaDaZona, lados, posicionar } from './grade'

const mapa = (componentes: Componente[], zonas: string[] = []): Mapa => ({
  versao: 1,
  zonas: zonas.map((id) => ({ id, nome: id })),
  componentes,
  ligacoes: [],
  fluxos: [],
})
const c = (id: string, extra: Partial<Componente> = {}): Componente => ({ id, nome: id, ...extra })
const celula = (l: ReturnType<typeof posicionar>, id: string) => {
  const p = l.componentes.find((x) => x.componente.id === id)!
  return [p.coluna, p.linha]
}

describe('posicionar', () => {
  it('usa as células do arquivo e calcula x e y', () => {
    const l = posicionar(mapa([c('api', { coluna: 2, linha: 1 })]))
    expect(l.componentes[0]).toMatchObject({ coluna: 2, linha: 1, x: 2 * PASSO.x, y: 1 * PASSO.y })
    expect(l.problemas).toEqual([])
  })

  it('avisa da colisão e manda o segundo para os pendentes', () => {
    const l = posicionar(mapa([c('a', { coluna: 0, linha: 0 }), c('b', { coluna: 0, linha: 0 })]))
    expect(l.problemas).toEqual([{ tipo: 'aviso', texto: '"a" e "b" estão na mesma célula (0, 0)' }])
    expect(celula(l, 'a')).toEqual([0, 0])
    expect(celula(l, 'b')).toEqual([1, 0])
  })

  it('põe o pendente embaixo da zona, descendo se a célula estiver ocupada', () => {
    const l = posicionar(
      mapa(
        [
          c('a', { zona: 'z', coluna: 3, linha: 0 }),
          c('b', { zona: 'z', coluna: 4, linha: 1 }),
          c('p', { zona: 'z' }),
          c('q', { zona: 'z' }),
          c('o', { coluna: 3, linha: 2 }),
        ],
        ['z'],
      ),
    )
    // primeira coluna da zona = 3; última linha = 1; (3,2) ocupada pelo "o"; então (3,3); o próximo, (3,4)
    expect(celula(l, 'p')).toEqual([3, 3])
    expect(celula(l, 'q')).toEqual([3, 4])
  })

  it('manda a zona nova para a coluna seguinte e os pendentes dela descem', () => {
    const l = posicionar(
      mapa(
        [c('a', { coluna: 5, linha: 0 }), c('n1', { zona: 'z' }), c('n2', { zona: 'z' }), c('m1', { zona: 'w' })],
        ['z', 'w'],
      ),
    )
    expect(celula(l, 'n1')).toEqual([6, 0])
    expect(celula(l, 'n2')).toEqual([6, 1])
    expect(celula(l, 'm1')).toEqual([7, 0])
  })

  it('agrupa os soltos pendentes numa coluna nova', () => {
    const l = posicionar(mapa([c('a', { coluna: 1, linha: 0 }), c('s1'), c('s2')]))
    expect(celula(l, 's1')).toEqual([2, 0])
    expect(celula(l, 's2')).toEqual([2, 1])
  })

  it('começa na coluna 0 num mapa sem células', () => {
    const l = posicionar(mapa([c('s1')]))
    expect(celula(l, 's1')).toEqual([0, 0])
  })

  it('calcula a caixa da zona com a folga e omite zona sem cartão', () => {
    const l = posicionar(
      mapa([c('a', { zona: 'z', coluna: 1, linha: 1 }), c('b', { zona: 'z', coluna: 2, linha: 2 })], ['z', 'vazia']),
    )
    expect(l.zonas).toHaveLength(1)
    expect(l.zonas[0]).toMatchObject({
      x: PASSO.x - FOLGA_DA_ZONA,
      y: PASSO.y - FOLGA_DA_ZONA,
      largura: PASSO.x + CARTAO.largura + 2 * FOLGA_DA_ZONA,
      altura: PASSO.y + CARTAO.altura + 2 * FOLGA_DA_ZONA,
    })
  })

  it('avisa quando duas zonas se sobrepõem', () => {
    const l = posicionar(
      mapa(
        [
          c('a', { zona: 'z', coluna: 0, linha: 0 }),
          c('b', { zona: 'z', coluna: 2, linha: 0 }),
          c('d', { zona: 'w', coluna: 1, linha: 0 }),
        ],
        ['z', 'w'],
      ),
    )
    expect(l.problemas).toContainEqual({ tipo: 'aviso', texto: 'As zonas "z" e "w" se sobrepõem' })
  })

  it('avisa do cartão dentro de zona alheia, inclusive o solto', () => {
    const l = posicionar(
      mapa(
        [
          c('a', { zona: 'z', coluna: 0, linha: 0 }),
          c('b', { zona: 'z', coluna: 2, linha: 0 }),
          c('s', { coluna: 1, linha: 0 }),
        ],
        ['z'],
      ),
    )
    expect(l.problemas).toEqual([{ tipo: 'aviso', texto: '"s" fica dentro da zona "z", mas não é dela' }])
  })
})

describe('caixaDaZona', () => {
  it('dá a caixa da zona pelas células dos cartões dela, com a folga, como o posicionar', () => {
    const zona = { id: 'z', nome: 'z' }
    expect(caixaDaZona(zona, [{ coluna: 2, linha: 2 }, { coluna: 1, linha: 1 }])).toEqual({
      zona,
      x: PASSO.x - FOLGA_DA_ZONA,
      y: PASSO.y - FOLGA_DA_ZONA,
      largura: PASSO.x + CARTAO.largura + 2 * FOLGA_DA_ZONA,
      altura: PASSO.y + CARTAO.altura + 2 * FOLGA_DA_ZONA,
    })
  })
})

describe('lados', () => {
  it('desce quando o alvo está embaixo no mesmo x', () => {
    expect(lados({ x: 0, y: 0 }, { x: 0, y: 100 })).toEqual({ saida: 'bottom', entrada: 'top' })
  })
  it('sobe quando o alvo está em cima no mesmo x', () => {
    expect(lados({ x: 0, y: 100 }, { x: 0, y: 0 })).toEqual({ saida: 'top', entrada: 'bottom' })
  })
  it('sai pela direita quando o alvo está à direita', () => {
    expect(lados({ x: 0, y: 0 }, { x: 50, y: 10 })).toEqual({ saida: 'right', entrada: 'left' })
  })
  it('sai pela esquerda quando o alvo está à esquerda', () => {
    expect(lados({ x: 50, y: 0 }, { x: 0, y: 10 })).toEqual({ saida: 'left', entrada: 'right' })
  })
})
