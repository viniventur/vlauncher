import { beforeEach, describe, expect, it } from 'vitest'
import { algoPorCima, useUi } from './ui'

const inicial = useUi.getState()
beforeEach(() => useUi.setState(inicial, true))

describe('o que está aberto na tela', () => {
  it('um diálogo, a busca ou o canvas ficam por cima dos painéis', () => {
    expect(algoPorCima(useUi.getState())).toBe(false)
    useUi.getState().abrirBusca(true)
    expect(algoPorCima(useUi.getState())).toBe(true)
    useUi.getState().abrirBusca(false)
    useUi.getState().abrirDialogo({ tipo: 'contas' })
    expect(algoPorCima(useUi.getState())).toBe(true)
    useUi.getState().abrirDialogo(null)
    useUi.getState().abrirArquitetura({ tipo: 'app', id: 'a1' })
    expect(algoPorCima(useUi.getState())).toBe(true)
  })

  it('abrir o canvas não fecha o painel de baixo', () => {
    useUi.getState().abrirApp('a1')
    useUi.getState().abrirArquitetura({ tipo: 'app', id: 'a1' })
    expect(useUi.getState()).toMatchObject({ appAberto: 'a1', arquitetura: { tipo: 'app', id: 'a1' } })
  })

  it('abrir um painel ou o monitor com o canvas aberto fecha o canvas', () => {
    const { abrirApp, abrirSubgrupo, abrirMonitor, abrirArquitetura } = useUi.getState()
    abrirArquitetura({ tipo: 'subgrupo', id: 's1' })
    abrirApp('a2')
    expect(useUi.getState()).toMatchObject({ appAberto: 'a2', arquitetura: null })
    abrirArquitetura({ tipo: 'app', id: 'a2' })
    abrirSubgrupo('s1')
    expect(useUi.getState()).toMatchObject({ subgrupoAberto: 's1', appAberto: null, arquitetura: null })
    abrirArquitetura({ tipo: 'app', id: 'a2' })
    abrirMonitor(true)
    expect(useUi.getState()).toMatchObject({ monitorAberto: true, subgrupoAberto: null, arquitetura: null })
  })

  it('fechar um painel deixa o canvas como está', () => {
    const { abrirApp, abrirMonitor, abrirArquitetura } = useUi.getState()
    abrirApp('a1')
    abrirArquitetura({ tipo: 'app', id: 'a1' })
    abrirApp(null)
    abrirMonitor(false)
    expect(useUi.getState().arquitetura).toEqual({ tipo: 'app', id: 'a1' })
  })
})
