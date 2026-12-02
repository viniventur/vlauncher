import { describe, expect, it } from 'vitest'
import { desenhar, type EntradaDoDesenho } from '../../lib/arquitetura/desenho'
import { MAPA_DA_API, MAPA_DA_LOJA } from '../../lib/arquitetura/exemplos'
import type { Mapa } from '../../lib/arquitetura/formato'
import type { FontesDoVivo } from '../../lib/arquitetura/vivo'
import type { Conteiner } from '../../lib/tipos'
import {
  caminhoNaPasta,
  cartaoPeloTeclado,
  estadosDosCartoes,
  fluxosDoCartao,
  setasAcesas,
  setasDoCartao,
  temServico,
  vistaQueMostra,
  vizinhos,
  type Estados,
} from './cartoes'

const loja: EntradaDoDesenho = { appId: 'a1', nome: 'loja-online', local: 'main', repositorio: 'loja-online', mapa: MAPA_DA_LOJA }
const api: EntradaDoDesenho = { appId: 'a2', nome: 'api-pagamentos', local: 'main', repositorio: 'api-pagamentos', mapa: MAPA_DA_API }
const soAApi = () => desenhar([api], { quadros: false })

const PASTA_DA_API = 'D:\\projetos\\trabalho\\api-pagamentos'
const COMPOSE: Conteiner[] = [
  { pasta: 'd:/projetos/trabalho/api-pagamentos', servico: 'db', estado: 'running', saude: 'healthy' },
  { pasta: PASTA_DA_API, servico: 'redis', estado: 'running', saude: null },
  { pasta: PASTA_DA_API, servico: 'fila', estado: 'running', saude: 'starting' },
]
const fontesDaApi = (f: Partial<FontesDoVivo> = {}): Record<string, FontesDoVivo> => ({
  a2: { pasta: PASTA_DA_API, portas: [3000], conteineres: COMPOSE, ...f },
})

// Um mapa pequeno, de um app só: o navegador passa pelo Caddy até o Nginx, e o Nginx chama a API duas vezes.
const mapaDoCaddy: Mapa = {
  versao: 1,
  zonas: [],
  componentes: [
    { id: 'navegador', nome: 'Navegador', coluna: 0, linha: 0 },
    { id: 'caddy', nome: 'Caddy', coluna: 1, linha: 0 },
    { id: 'nginx', nome: 'Nginx', coluna: 2, linha: 0 },
    { id: 'api', nome: 'API', coluna: 3, linha: 0 },
    { id: 'coleta', nome: 'Coleta', coluna: 3, linha: 1 },
  ],
  ligacoes: [
    { de: 'navegador', para: 'caddy' },
    { de: 'caddy', para: 'nginx' },
    { de: 'nginx', para: 'api', rotulo: '/api' },
    { de: 'nginx', para: 'api', rotulo: '/admin' },
  ],
  fluxos: [
    {
      id: 'abrir',
      nome: 'Abrir a página',
      passos: [
        { em: 'navegador', texto: 'Você abre a página.' },
        { em: 'nginx', texto: 'Pelo Caddy, o pedido chega ao Nginx.' },
      ],
    },
  ],
}
const doCaddy = () => desenhar([{ appId: 'p', nome: 'praia', local: 'main', repositorio: 'praia', mapa: mapaDoCaddy }], { quadros: false })

describe('o estado ao vivo dos cartões', () => {
  it('cada cartão com as fontes do app dele: a porta, o contêiner da pasta e, sem vivo, nada', () => {
    expect(estadosDosCartoes(soAApi(), fontesDaApi())).toEqual({
      'a2:nginx': null,
      'a2:redis': 'rodando',
      'a2:api': 'rodando',
      'a2:postgres': 'rodando',
      'a2:fila': 'subindo',
      'a2:gateway': null,
    })
  })

  it('sem a resposta do Docker, o serviço fica sem estado; a porta fora do ar fica parada', () => {
    const estados = estadosDosCartoes(soAApi(), fontesDaApi({ portas: [], conteineres: null }))
    expect(estados['a2:redis']).toBeNull()
    expect(estados['a2:fila']).toBeNull()
    expect(estados['a2:api']).toBe('parado')
  })

  it('o app sem fontes fica sem estado', () => {
    const estados = estadosDosCartoes(desenhar([loja, api], { quadros: true }), fontesDaApi())
    expect(estados['a1:app']).toBeNull()
    expect(estados['a2:fila']).toBe('subindo')
  })

  it('pergunta ao Docker só quando algum cartão diz o serviço', () => {
    expect(temServico(soAApi())).toBe(true)
    expect(temServico(desenhar([loja], { quadros: false }))).toBe(false)
  })
})

describe('as setas acesas', () => {
  it('acende com uma ponta rodando e nenhuma parada; a subindo não apaga, nem acende sozinha', () => {
    const acesas = setasAcesas(soAApi(), estadosDosCartoes(soAApi(), fontesDaApi()))
    // nginx → api, api → redis, api → postgres, api → gateway, api → fila, fila → redis e gateway → api; a fila →
    // gateway fica apagada.
    expect([...acesas].sort()).toEqual(['seta:a2:0', 'seta:a2:1', 'seta:a2:2', 'seta:a2:3', 'seta:a2:4', 'seta:a2:6', 'seta:a2:7'])
  })

  it('a API parada apaga as setas dela', () => {
    const acesas = setasAcesas(soAApi(), estadosDosCartoes(soAApi(), fontesDaApi({ portas: [] })))
    // Fica só a da fila para o Redis, que não passa pela API.
    expect([...acesas]).toEqual(['seta:a2:6'])
  })

  it('a ponta num quadro conta como sem estado', () => {
    const desenho = desenhar([loja, { ...api, mapa: null }], { quadros: true })
    const paraOQuadro = desenho.setas.find((s) => s.para === 'quadro:a2')!
    const estados: Estados = { 'a1:navegador': 'rodando', 'quadro:a2': 'parado' }
    expect(setasAcesas(desenho, estados).has(paraOQuadro.chave)).toBe(true)
  })
})

describe('as setas realçadas de um cartão', () => {
  it('as que saem dele e as que chegam nele', () => {
    expect([...setasDoCartao(soAApi(), 'a2:api')].sort()).toEqual(['seta:a2:0', 'seta:a2:1', 'seta:a2:2', 'seta:a2:3', 'seta:a2:4', 'seta:a2:7'])
    expect([...setasDoCartao(soAApi(), 'a2:gateway')].sort()).toEqual(['seta:a2:3', 'seta:a2:5', 'seta:a2:7'])
    expect(setasDoCartao(soAApi(), 'a2:sumiu').size).toBe(0)
  })
})

describe('quem chama e quem é chamado', () => {
  it('pelas setas, na ordem delas, com o ícone', () => {
    const { chama, chamadoPor } = vizinhos(soAApi(), 'a2:api')
    expect(chama.map((v) => v.nome)).toEqual(['Redis', 'PostgreSQL', 'Gateway de pagamento', 'Fila de estornos'])
    expect(chamadoPor).toEqual([
      { chave: 'a2:nginx', nome: 'Nginx', icone: 'shield', cartao: true },
      { chave: 'a2:gateway', nome: 'Gateway de pagamento', icone: 'credit-card', cartao: true },
    ])
    expect(vizinhos(soAApi(), 'a2:gateway').chamadoPor.map((v) => v.nome)).toEqual(['API', 'Fila de estornos'])
  })

  it('duas setas entre os mesmos cartões dão um nome só', () => {
    expect(vizinhos(doCaddy(), 'p:nginx').chama.map((v) => v.chave)).toEqual(['p:api'])
    expect(vizinhos(doCaddy(), 'p:api').chamadoPor.map((v) => v.chave)).toEqual(['p:nginx'])
    expect(vizinhos(doCaddy(), 'p:coleta')).toEqual({ chama: [], chamadoPor: [] })
  })

  it('no mapa juntado, o vizinho de outro app leva o nome do app; o quadro não se escolhe', () => {
    const juntos = desenhar([loja, api], { quadros: true })
    expect(vizinhos(juntos, 'a2:nginx').chamadoPor).toEqual([{ chave: 'a1:navegador', nome: 'Navegador', icone: 'laptop', app: 'loja-online', cartao: true }])
    const semMapa = desenhar([loja, { ...api, mapa: null }], { quadros: true })
    expect(vizinhos(semMapa, 'a1:navegador').chama).toContainEqual({ chave: 'quadro:a2', nome: 'api-pagamentos', cartao: false })
  })
})

describe('os fluxos que passam por um cartão', () => {
  const nomes = (desenho: ReturnType<typeof soAApi>, chave: string) => fluxosDoCartao(desenho, chave).map((f) => f.nome)

  it('os que têm um passo nele', () => {
    expect(nomes(soAApi(), 'a2:fila')).toEqual(['Estornar um pagamento'])
    expect(nomes(soAApi(), 'a2:redis')).toEqual(['Cobrar um pedido', 'Consultar um pagamento'])
    expect(nomes(soAApi(), 'a2:nginx')).toEqual(['Cobrar um pedido', 'Estornar um pagamento', 'Consultar um pagamento'])
  })

  it('e os que atravessam por ele entre dois passos', () => {
    expect(nomes(doCaddy(), 'p:caddy')).toEqual(['Abrir a página'])
    expect(nomes(doCaddy(), 'p:api')).toEqual([])
  })

  it('no mapa juntado, com o app na frente', () => {
    expect(nomes(desenhar([loja, api], { quadros: true }), 'a2:gateway')).toContain('loja-online · Fechar a compra')
  })
})

describe('o cartão que o teclado escolhe', () => {
  it('o Enter ou o Espaço no próprio nó do cartão o escolhem', () => {
    expect(cartaoPeloTeclado('Enter', { no: 'a2:api', noProprio: true })).toBe('a2:api')
    expect(cartaoPeloTeclado(' ', { no: 'a2:api', noProprio: true })).toBe('a2:api')
  })

  it('num botão de dentro do cartão (o "↗ em X"), a tecla é do botão', () => {
    expect(cartaoPeloTeclado('Enter', { no: 'a1:pagamentos', noProprio: false })).toBeNull()
    expect(cartaoPeloTeclado(' ', { no: 'a1:pagamentos', noProprio: false })).toBeNull()
  })

  it('outra tecla, ou fora de um cartão, nada', () => {
    expect(cartaoPeloTeclado('a', { no: 'a2:api', noProprio: true })).toBeNull()
    expect(cartaoPeloTeclado('Enter', { no: null, noProprio: false })).toBeNull()
  })
})

describe('a vista que mostra o cartão escolhido', () => {
  const cartao = { x: 400, y: 100, largura: 260, altura: 96 }
  const area = { largura: 800, altura: 600 }

  it('o cartão que já aparece inteiro não mexe na câmera', () => {
    expect(vistaQueMostra(cartao, { x: 0, y: 0, zoom: 1 }, area)).toBeNull()
  })

  it('o que passou da borda da direita ou de baixo volta, até a folga', () => {
    // Com zoom 2, o cartão vai de 800 a 1320 em x e de 200 a 392 em y: anda 552 para a esquerda.
    expect(vistaQueMostra(cartao, { x: 0, y: 0, zoom: 2 }, area)).toEqual({ x: -552, y: 0, zoom: 2 })
    expect(vistaQueMostra(cartao, { x: 0, y: 450, zoom: 1 }, area)).toEqual({ x: 0, y: 372, zoom: 1 })
  })

  it('o que passou da esquerda ou de cima também; o que não cabe mostra o começo', () => {
    expect(vistaQueMostra(cartao, { x: -500, y: -120, zoom: 1 }, area)).toEqual({ x: -368, y: -68, zoom: 1 })
    expect(vistaQueMostra(cartao, { x: 0, y: 0, zoom: 1 }, { largura: 200, altura: 600 })).toEqual({ x: -368, y: 0, zoom: 1 })
  })

  it('sem o tamanho da área, nada', () => {
    expect(vistaQueMostra(cartao, { x: -5000, y: 0, zoom: 1 }, { largura: 0, altura: 0 })).toBeNull()
  })
})

describe('o caminho de uma pasta do mapa', () => {
  it('dentro da pasta do app, com as barras do Windows', () => {
    expect(caminhoNaPasta('D:\\projetos\\api', 'src/cache')).toBe('D:\\projetos\\api\\src\\cache')
    expect(caminhoNaPasta('D:\\projetos\\api\\', './nginx/nginx.conf')).toBe('D:\\projetos\\api\\nginx\\nginx.conf')
    expect(caminhoNaPasta('D:/projetos/api', 'docs/')).toBe('D:\\projetos\\api\\docs')
    // Um nome com dois pontos no meio não sobe de pasta.
    expect(caminhoNaPasta('D:\\projetos\\api', 'src/a..b')).toBe('D:\\projetos\\api\\src\\a..b')
  })

  it('o ponto é a própria pasta', () => {
    expect(caminhoNaPasta('D:\\projetos\\api', '.')).toBe('D:\\projetos\\api')
    expect(caminhoNaPasta('D:\\', 'src')).toBe('D:\\src')
  })

  it('o caminho que sairia da pasta do app não abre', () => {
    for (const fora of [
      'C:\\Windows\\System32',
      'C:Windows',
      'c:/x',
      '/docs/',
      '\\docs',
      '\\\\servidor\\pasta',
      '..',
      '../outro-app',
      'src/../../..',
      'src\\..\\..\\Windows',
      '...',
      'src/.. /x',
      ' ../x',
      'nota.txt:oculto',
    ]) {
      expect(caminhoNaPasta('D:\\projetos\\api', fora), fora).toBeNull()
    }
  })
})
