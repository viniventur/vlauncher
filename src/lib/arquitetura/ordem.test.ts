import { describe, expect, it } from 'vitest'
import { ordenar, type Apontadas } from './ordem'

const aponta = (pares: [string, string[]][]): Apontadas<string> => new Map(pares.map(([de, para]) => [de, new Set(para)]))

describe('ordenar', () => {
  it('põe quem aponta antes de para quem aponta, mesmo vindo depois', () => {
    expect(ordenar(['api', 'front'], aponta([['front', ['api']]]))).toEqual(['front', 'api'])
  })

  it('entre as livres, vence a que veio antes', () => {
    // Saído o front, a API fica livre e vem antes do admin, que veio depois dela.
    expect(ordenar(['api', 'front', 'admin'], aponta([['front', ['api']]]))).toEqual(['front', 'api', 'admin'])
  })

  it('num ciclo só, segue a ordem recebida', () => {
    const ciclo = aponta([
      ['api', ['front']],
      ['front', ['api']],
    ])
    expect(ordenar(['api', 'front'], ciclo)).toEqual(['api', 'front'])
    expect(ordenar(['front', 'api'], ciclo)).toEqual(['front', 'api'])
  })

  it('num ciclo, solta a primeira das que estão nele e continua a ordem com as outras', () => {
    // front ↔ api é um ciclo, e a api aponta para a infra, que está fora dele: a infra vem depois da api.
    const comInfra = aponta([
      ['front', ['api']],
      ['api', ['front', 'infra']],
    ])
    expect(ordenar(['infra', 'front', 'api'], comInfra)).toEqual(['front', 'api', 'infra'])
  })
})
