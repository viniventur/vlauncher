import { describe, expect, it } from 'vitest'
import { desenhar, type EntradaDoDesenho } from '../../lib/arquitetura/desenho'
import { MAPA_DA_API, MAPA_DA_LOJA } from '../../lib/arquitetura/exemplos'
import { CARTAO } from '../../lib/arquitetura/grade'
import { CAMADA, arestaDaSeta, chavesDosNos, elementosDoDesenho } from './elementos'

const loja: EntradaDoDesenho = { appId: 'a1', nome: 'loja-online', local: 'main', repositorio: 'loja-online', mapa: MAPA_DA_LOJA }
const api: EntradaDoDesenho = { appId: 'a2', nome: 'api-pagamentos', local: 'main', repositorio: 'api-pagamentos', mapa: MAPA_DA_API }

describe('os nós e as arestas do canvas', () => {
  it('um nó por cartão e por zona, no lugar e no tamanho do desenho, parado', () => {
    const desenho = desenhar([api], { quadros: false })
    const { nos } = elementosDoDesenho(desenho)
    expect(nos).toHaveLength(desenho.cartoes.length + desenho.zonas.length)
    const redis = nos.find((n) => n.id === 'a2:redis')!
    const cartao = desenho.cartoes.find((c) => c.chave === 'a2:redis')!
    expect(redis).toMatchObject({ type: 'cartao', position: { x: cartao.x, y: cartao.y }, width: CARTAO.largura, height: CARTAO.altura })
    expect(redis).toMatchObject({ draggable: false, selectable: false, connectable: false })
    // O cartão recebe o foco do Tab, como um botão com o nome dele; a zona, não.
    expect(redis).toMatchObject({ focusable: true, ariaRole: 'button', ariaLabel: 'Redis', domAttributes: { 'aria-roledescription': 'componente' } })
    expect(redis.data).toEqual({ cartao })
    const servidor = nos.find((n) => n.id === 'zona:a2:servidor')!
    const zona = desenho.zonas.find((z) => z.chave === 'zona:a2:servidor')!
    expect(servidor).toMatchObject({ type: 'zona', position: { x: zona.x, y: zona.y }, width: zona.largura, height: zona.altura })
    expect(servidor.focusable).toBe(false)
  })

  it('o quadro embaixo, a zona no meio e o cartão em cima, nessa ordem', () => {
    const { nos } = elementosDoDesenho(desenhar([loja, api], { quadros: true }))
    const tipos = nos.map((n) => n.type)
    expect(tipos.lastIndexOf('quadro')).toBeLessThan(tipos.indexOf('zona'))
    expect(tipos.lastIndexOf('zona')).toBeLessThan(tipos.indexOf('cartao'))
    for (const no of nos) expect(no.zIndex).toBe(CAMADA[no.type!])
    const quadro = nos.find((n) => n.id === 'quadro:a2')!
    expect(quadro.type).toBe('quadro')
    expect(quadro.width).toBeGreaterThan(CARTAO.largura)
  })

  it('cada seta sai e chega pelas alças do lado que o desenho escolheu', () => {
    const desenho = desenhar([api], { quadros: false })
    const { arestas } = elementosDoDesenho(desenho)
    expect(arestas).toHaveLength(desenho.setas.length)
    const paraOGateway = arestas.find((a) => a.source === 'a2:api' && a.target === 'a2:gateway')!
    expect(paraOGateway).toMatchObject({ type: 'seta', sourceHandle: 's-right', targetHandle: 't-left', zIndex: CAMADA.seta })
    const paraORedis = arestas.find((a) => a.target === 'a2:redis')!
    expect(paraORedis).toMatchObject({ sourceHandle: 's-top', targetHandle: 't-bottom' })
    expect(paraORedis.data?.seta.rotulo).toBe('idempotência')
    expect(arestas.find((a) => a.target === 'a2:fila')?.data?.seta.tracejada).toBe(true)
  })

  it('a aresta leva o afastamento do rótulo que encostaria no de outra seta', () => {
    const { arestas } = elementosDoDesenho(desenhar([api], { quadros: false }))
    // O webhook, na mesma linha da cobrança, anda por ela; os outros rótulos ficam onde a Seta os põe.
    expect(arestas.filter((a) => a.data?.afastamento).map((a) => a.data?.seta.rotulo)).toEqual(['avisa por webhook'])
    const { x, y } = arestas.find((a) => a.data?.afastamento)!.data!.afastamento!
    expect(y).toBe(0)
    expect(x).not.toBe(0)
  })

  it('no mapa juntado, a seta que atravessa vai de um quadro ao outro, sem o cartão da referência', () => {
    const { nos, arestas } = elementosDoDesenho(desenhar([loja, api], { quadros: true }))
    expect(nos.some((n) => n.id === 'a1:pagamentos')).toBe(false)
    expect(arestas.find((a) => a.source === 'a1:navegador' && a.target === 'a2:nginx')).toBeDefined()
  })

  it('a seta provisória do fluxo é uma aresta como as outras, marcada', () => {
    const provisoria = { chave: 'provisoria:a2:pular:1', de: 'a2:fila', para: 'a2:nginx', tracejada: true, saida: 'left', entrada: 'right' } as const
    expect(arestaDaSeta(provisoria, true)).toMatchObject({
      id: 'provisoria:a2:pular:1',
      type: 'seta',
      source: 'a2:fila',
      target: 'a2:nginx',
      sourceHandle: 's-left',
      targetHandle: 't-right',
      data: { seta: provisoria, provisoria: true },
    })
    expect(arestaDaSeta(provisoria).data).toEqual({ seta: provisoria })
  })

  it('o conjunto das chaves não depende da ordem', () => {
    expect(chavesDosNos([{ id: 'b' }, { id: 'a' }])).toBe(chavesDosNos([{ id: 'a' }, { id: 'b' }]))
    expect(chavesDosNos([{ id: 'a' }])).not.toBe(chavesDosNos([{ id: 'a' }, { id: 'b' }]))
  })
})
