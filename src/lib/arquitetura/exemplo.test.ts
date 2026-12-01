import { describe, expect, it } from 'vitest'
import { lerMapa } from './conferir'
import { desenhar, type EntradaDoDesenho } from './desenho'
import { MAPA_DA_API, MAPA_DA_LOJA } from './exemplos'

// Os mapas do modo de exemplo (src/lib/exemplo.ts) abrem limpos: o canvas de mentira começa sem aviso.
const entradas: EntradaDoDesenho[] = [
  { appId: 'a1', nome: 'loja-online', local: 'pasta principal', repositorio: 'loja-online', mapa: MAPA_DA_LOJA },
  { appId: 'a2', nome: 'api-pagamentos', local: 'pasta principal', repositorio: 'api-pagamentos', mapa: MAPA_DA_API },
]

describe('os mapas de exemplo', () => {
  it.each(entradas)('o da $nome passa no conferir sem erro nem aviso', ({ mapa }) => {
    expect(lerMapa(JSON.stringify(mapa)).problemas).toEqual([])
  })

  it('desenham sozinhos e juntos sem aviso, e a compra segue pela API', () => {
    for (const entrada of entradas) expect(desenhar([entrada], { quadros: false }).problemas).toEqual([])
    const juntos = desenhar(entradas, { quadros: true })
    expect(juntos.problemas).toEqual([])
    const compra = juntos.fluxos.find((f) => f.chave === 'a1:comprar')
    expect(compra?.passos.map((p) => p.em)).toEqual([
      'a1:navegador',
      'a2:nginx',
      'a2:api',
      'a2:redis',
      'a2:gateway',
      'a2:postgres',
      'a1:navegador',
    ])
  })
})
