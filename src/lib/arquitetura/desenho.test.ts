import { describe, expect, it } from 'vitest'
import { caminhoNoDesenho, desenhar, type EntradaDoDesenho } from './desenho'
import type { Fluxo, Mapa } from './formato'
import { FOLGA_DA_ZONA, PASSO } from './grade'

// O par fictício: a loja-front (o navegador chama a API, que mora no outro repositório) e a loja-api
// (a entrada no nginx; nginx → api → postgres, com a api e o postgres na zona "servidor").
const mapaDaLoja = (extra: Partial<Mapa> = {}): Mapa => ({
  versao: 1,
  zonas: [],
  componentes: [
    { id: 'navegador', nome: 'Navegador', coluna: 0, linha: 0 },
    { id: 'api', nome: 'API da loja', coluna: 1, linha: 0, repositorio: 'loja-api' },
  ],
  ligacoes: [{ de: 'navegador', para: 'api', rotulo: '/api' }],
  fluxos: [
    {
      id: 'comprar',
      nome: 'Fechar a compra',
      passos: [
        { em: 'navegador', texto: 'Você confirma o carrinho.' },
        { em: 'api', texto: 'O pedido vai para a API.', segue: 'criar-pedido' },
        { em: 'navegador', texto: 'A tela de obrigado mostra o número do pedido.' },
      ],
    },
  ],
  ...extra,
})

const mapaDaApi = (extra: Partial<Mapa> = {}): Mapa => ({
  versao: 1,
  entrada: 'nginx',
  zonas: [{ id: 'servidor', nome: 'Servidor' }],
  componentes: [
    { id: 'nginx', nome: 'Nginx', coluna: 0, linha: 0 },
    { id: 'api', nome: 'API', zona: 'servidor', coluna: 1, linha: 0 },
    { id: 'postgres', nome: 'Postgres', zona: 'servidor', coluna: 2, linha: 0 },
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
  ...extra,
})

// A loja-api que devolve a resposta à loja e segue para um fluxo dela (o "comprar" fecha um ciclo de segue).
const mapaQueVolta = (segue = 'comprar') =>
  mapaDaApi({
    componentes: [...mapaDaApi().componentes, { id: 'loja', nome: 'A loja', repositorio: 'loja-front' }],
    fluxos: [
      {
        id: 'criar-pedido',
        nome: 'Criar o pedido',
        passos: [
          { em: 'nginx', texto: 'O Nginx recebe o pedido.' },
          { em: 'loja', texto: 'A resposta volta para a loja.', segue },
        ],
      },
    ],
  })

// A loja-api atrás de uma borda que mora no repositório loja-infra: a entrada dela é outra referência.
const apiAtrasDaBorda = (): Mapa => ({
  versao: 1,
  entrada: 'borda',
  zonas: [],
  componentes: [
    { id: 'borda', nome: 'Borda', repositorio: 'loja-infra' },
    { id: 'api', nome: 'API' },
  ],
  ligacoes: [{ de: 'borda', para: 'api' }],
  fluxos: [],
})

// A loja-api com o cartão da loja e a seta que sai dele para o nginx (a resposta, por exemplo).
const apiQueResponde = (extra: Partial<Mapa> = {}) =>
  mapaDaApi({
    componentes: [...mapaDaApi().componentes, { id: 'loja', nome: 'A loja', repositorio: 'loja-front' }],
    ligacoes: [...mapaDaApi().ligacoes, { de: 'loja', para: 'nginx' }],
    ...extra,
  })

const entrada = (appId: string, nome: string, mapa: Mapa | null, extra: Partial<EntradaDoDesenho> = {}): EntradaDoDesenho => ({
  appId,
  nome,
  local: 'pasta principal',
  repositorio: nome,
  mapa,
  ...extra,
})
const lojaFront = (mapa: Mapa | null = mapaDaLoja()) => entrada('front', 'loja-front', mapa)
const lojaApi = (mapa: Mapa | null = mapaDaApi()) => entrada('api', 'loja-api', mapa, { local: 'feat/pedidos' })
const lojaInfra = () =>
  entrada('infra', 'loja-infra', {
    versao: 1,
    entrada: 'proxy',
    zonas: [],
    componentes: [{ id: 'proxy', nome: 'Proxy' }],
    ligacoes: [],
    fluxos: [],
  })
const aviso = (texto: string) => ({ tipo: 'aviso', texto })
/** No mapa juntado, o aviso leva o app cujo mapa precisa mudar. */
const avisoDe = (appId: string, texto: string) => ({ tipo: 'aviso', texto, appId })

describe('desenhar um mapa só', () => {
  it('põe o app na frente das chaves e os cartões nas posições da grade', () => {
    const d = desenhar([lojaFront()], { quadros: false })
    expect(d.quadros).toEqual([])
    expect(d.cartoes.map((c) => [c.chave, c.appId, c.x, c.y])).toEqual([
      ['front:navegador', 'front', 0, 0],
      ['front:api', 'front', PASSO.x, 0],
    ])
    expect(d.setas).toEqual([
      { chave: 'seta:front:0', de: 'front:navegador', para: 'front:api', rotulo: '/api', saida: 'right', entrada: 'left' },
    ])
    expect(d.fluxos.map((f) => [f.chave, f.appId, f.nome])).toEqual([['front:comprar', 'front', 'Fechar a compra']])
    expect(d.problemas).toEqual([])
  })

  it('deixa as zonas onde a grade pôs, sem deslocar, com o app e o id na chave', () => {
    expect(desenhar([lojaApi()], { quadros: false }).zonas).toEqual([
      {
        chave: 'zona:api:servidor',
        appId: 'api',
        zona: { id: 'servidor', nome: 'Servidor' },
        x: PASSO.x - FOLGA_DA_ZONA,
        y: -FOLGA_DA_ZONA,
        largura: PASSO.x + 260 + 2 * FOLGA_DA_ZONA,
        altura: 96 + 2 * FOLGA_DA_ZONA,
      },
    ])
  })

  it('faz da referência um cartão, com o app que o launcher acha para o repositório', () => {
    const appDoRepositorio = (repositorio: string) => (repositorio === 'loja-api' ? 'api' : null)
    const d = desenhar([lojaFront()], { quadros: false, appDoRepositorio })
    expect(d.cartoes[1]!.referencia).toEqual({ repositorio: 'loja-api', appId: 'api' })
    expect(d.cartoes[0]).not.toHaveProperty('referencia')
    expect(desenhar([lojaFront()], { quadros: false }).cartoes[1]!.referencia).toEqual({ repositorio: 'loja-api', appId: null })
  })

  it('diz onde o fluxo continua no passo com segue no cartão de referência', () => {
    expect(desenhar([lojaFront()], { quadros: false }).fluxos[0]!.passos).toEqual([
      { em: 'front:navegador', texto: 'Você confirma o carrinho.' },
      { em: 'front:api', texto: 'O pedido vai para a API. Continua no mapa de loja-api.' },
      { em: 'front:navegador', texto: 'A tela de obrigado mostra o número do pedido.' },
    ])
    // Fora do cartão de referência, ou sem segue, o texto fica como está.
    const outro: Fluxo = {
      id: 'outro',
      nome: 'Outro',
      passos: [
        { em: 'navegador', texto: 'No navegador.', segue: 'criar-pedido' },
        { em: 'api', texto: 'Na API, sem segue.' },
      ],
    }
    const d = desenhar([lojaFront(mapaDaLoja({ fluxos: [outro] }))], { quadros: false })
    expect(d.fluxos[0]!.passos.map((p) => p.texto)).toEqual(['No navegador.', 'Na API, sem segue.'])
  })
})

describe('desenhar o mapa juntado', () => {
  const juntado = () => desenhar([lojaApi(), lojaFront()], { quadros: true })

  it('põe o front antes da API, mesmo vindo depois', () => {
    const d = juntado()
    expect(d.quadros.map((q) => q.appId)).toEqual(['front', 'api'])
    expect(d.fluxos.map((f) => f.chave)).toEqual(['front:comprar', 'api:criar-pedido'])
  })

  it('não resolve a referência ao próprio app nem a conta na ordem', () => {
    const comEla = mapaDaLoja({
      componentes: [
        ...mapaDaLoja().componentes,
        { id: 'loja', nome: 'A própria loja', coluna: 0, linha: 1, repositorio: 'loja-front' },
      ],
    })
    const d = desenhar([lojaApi(), lojaFront(comEla)], { quadros: true })
    expect(d.quadros.map((q) => q.appId)).toEqual(['front', 'api'])
    expect(d.cartoes.find((c) => c.chave === 'front:loja')!.referencia).toEqual({ repositorio: 'loja-front', appId: null })
  })

  it('desloca o segundo quadro para depois do primeiro, com a folga e a faixa do título', () => {
    const d = juntado()
    // loja-front: só o navegador (a referência some): 260 + 2·32 por 44 + 96 + 2·32.
    // loja-api: os cartões vão de 0 a 972 em x; a zona, de 332 a 996 em x e de −24 a 120 em y:
    // 996 + 2·32 por 44 + 144 + 2·32. Ela começa em 324 + PASSO.x = 680, e o conteúdo desloca
    // 680 + 32 em x e 44 + 32 + 24 em y.
    expect(d.quadros).toEqual([
      { chave: 'quadro:front', appId: 'front', nome: 'loja-front', local: 'pasta principal', x: 0, y: 0, largura: 324, altura: 204, vazio: false },
      { chave: 'quadro:api', appId: 'api', nome: 'loja-api', local: 'feat/pedidos', x: 680, y: 0, largura: 1060, altura: 252, vazio: false },
    ])
    expect(d.cartoes.map((c) => [c.chave, c.x, c.y])).toEqual([
      ['front:navegador', 32, 76],
      ['api:nginx', 712, 100],
      ['api:api', 712 + PASSO.x, 100],
      ['api:postgres', 712 + 2 * PASSO.x, 100],
    ])
    expect(d.zonas.map((z) => [z.chave, z.x, z.y, z.largura, z.altura])).toEqual([['zona:api:servidor', 1044, 76, 664, 144]])
  })

  it('tira a zona que só tinha a referência resolvida e cobre no quadro só o que fica desenhado', () => {
    const comZona = mapaDaLoja({
      zonas: [{ id: 'outro', nome: 'Outro repositório' }],
      componentes: [
        { id: 'navegador', nome: 'Navegador', coluna: 0, linha: 0 },
        { id: 'api', nome: 'API da loja', zona: 'outro', coluna: 1, linha: 0, repositorio: 'loja-api' },
      ],
    })
    // Sem quadros, a referência é um cartão, e a zona dela aparece.
    expect(desenhar([lojaFront(comZona)], { quadros: false }).zonas.map((z) => z.chave)).toEqual(['zona:front:outro'])
    const d = desenhar([lojaFront(comZona), lojaApi()], { quadros: true })
    expect(d.zonas.map((z) => z.chave)).toEqual(['zona:api:servidor'])
    // O quadro do front cobre só o navegador: a largura e a altura de um cartão, mais a folga e a faixa; o da
    // API vem logo depois, com o vão de PASSO.x.
    expect(d.quadros.map((q) => [q.chave, q.x, q.largura, q.altura])).toEqual([
      ['quadro:front', 0, 260 + 2 * 32, 44 + 96 + 2 * 32],
      ['quadro:api', 260 + 2 * 32 + PASSO.x, 1060, 252],
    ])
    expect(d.cartoes[0]).toMatchObject({ chave: 'front:navegador', x: 32, y: 44 + 32 })
  })

  it('encolhe para os cartões desenhados a zona de onde a referência saiu', () => {
    const juntos = mapaDaLoja({
      zonas: [{ id: 'cliente', nome: 'Cliente' }],
      componentes: [
        { id: 'navegador', nome: 'Navegador', zona: 'cliente', coluna: 0, linha: 0 },
        { id: 'api', nome: 'API da loja', zona: 'cliente', coluna: 1, linha: 0, repositorio: 'loja-api' },
      ],
    })
    // Sem quadros, a zona cobre as duas células, como na grade.
    expect(desenhar([lojaFront(juntos)], { quadros: false }).zonas[0]).toMatchObject({
      x: -FOLGA_DA_ZONA,
      largura: PASSO.x + 260 + 2 * FOLGA_DA_ZONA,
    })
    // No juntado, só a célula do navegador, sem o buraco; o quadro segue a zona (a folga dela, mais a do quadro).
    const d = desenhar([lojaFront(juntos), lojaApi()], { quadros: true })
    expect(d.zonas[0]).toEqual({
      chave: 'zona:front:cliente',
      appId: 'front',
      zona: { id: 'cliente', nome: 'Cliente' },
      x: 32,
      y: 44 + 32,
      largura: 260 + 2 * FOLGA_DA_ZONA,
      altura: 96 + 2 * FOLGA_DA_ZONA,
    })
    const largura = 260 + 2 * FOLGA_DA_ZONA + 2 * 32
    expect(d.quadros.map((q) => [q.chave, q.x, q.largura, q.altura])).toEqual([
      ['quadro:front', 0, largura, 44 + 96 + 2 * FOLGA_DA_ZONA + 2 * 32],
      ['quadro:api', largura + PASSO.x, 1060, 252],
    ])
  })

  it('tira o cartão da referência e leva a seta para a entrada da API', () => {
    const d = juntado()
    expect(d.cartoes.map((c) => c.chave)).not.toContain('front:api')
    expect(d.setas).toEqual([
      { chave: 'seta:front:0', de: 'front:navegador', para: 'api:nginx', rotulo: '/api', saida: 'right', entrada: 'left' },
      { chave: 'seta:api:0', de: 'api:nginx', para: 'api:api', saida: 'right', entrada: 'left' },
      { chave: 'seta:api:1', de: 'api:api', para: 'api:postgres', saida: 'right', entrada: 'left' },
    ])
    expect(d.problemas).toEqual([])
  })

  it('troca o passo com segue pelos passos do fluxo da API e depois volta ao navegador', () => {
    expect(juntado().fluxos).toEqual([
      {
        chave: 'front:comprar',
        appId: 'front',
        nome: 'loja-front · Fechar a compra',
        passos: [
          { em: 'front:navegador', texto: 'Você confirma o carrinho.' },
          { em: 'api:nginx', texto: 'O Nginx recebe o pedido.' },
          { em: 'api:api', texto: 'A API grava o pedido.' },
          { em: 'api:postgres', texto: 'O pedido fica no Postgres.' },
          { em: 'front:navegador', texto: 'A tela de obrigado mostra o número do pedido.' },
        ],
      },
      {
        chave: 'api:criar-pedido',
        appId: 'api',
        nome: 'loja-api · Criar o pedido',
        passos: [
          { em: 'api:nginx', texto: 'O Nginx recebe o pedido.' },
          { em: 'api:api', texto: 'A API grava o pedido.' },
          { em: 'api:postgres', texto: 'O pedido fica no Postgres.' },
        ],
      },
    ])
  })

  it('sem entrada na API, leva as setas ao quadro dela, com um aviso por seta', () => {
    const loja = mapaDaLoja({
      componentes: [...mapaDaLoja().componentes, { id: 'celular', nome: 'Celular', coluna: 0, linha: 1 }],
      ligacoes: [...mapaDaLoja().ligacoes, { de: 'celular', para: 'api' }],
      fluxos: [],
    })
    const d = desenhar([lojaFront(loja), lojaApi(mapaDaApi({ entrada: undefined }))], { quadros: true })
    expect(d.setas.slice(0, 2)).toEqual([
      { chave: 'seta:front:0', de: 'front:navegador', para: 'quadro:api', rotulo: '/api', saida: 'right', entrada: 'left' },
      { chave: 'seta:front:1', de: 'front:celular', para: 'quadro:api', saida: 'right', entrada: 'left' },
    ])
    expect(d.problemas).toEqual([
      // O aviso é da API: é o mapa dela que precisa dizer a entrada.
      avisoDe('api', 'loja-api: O mapa não diz a entrada: a seta de Navegador, de loja-front, chega no quadro'),
      avisoDe('api', 'loja-api: O mapa não diz a entrada: a seta de Celular, de loja-front, chega no quadro'),
    ])
  })

  it('faz da entrada sem mapa um quadro vazio do tamanho de um cartão, que recebe a seta e o passo', () => {
    const d = desenhar([lojaFront(), lojaApi(null)], { quadros: true })
    expect(d.quadros[1]).toEqual({
      chave: 'quadro:api',
      appId: 'api',
      nome: 'loja-api',
      local: 'feat/pedidos',
      x: 680,
      y: 0,
      largura: 324,
      altura: 204,
      vazio: true,
    })
    expect(d.setas).toEqual([
      { chave: 'seta:front:0', de: 'front:navegador', para: 'quadro:api', rotulo: '/api', saida: 'right', entrada: 'left' },
    ])
    expect(d.fluxos.map((f) => f.passos.map((p) => p.em))).toEqual([['front:navegador', 'quadro:api', 'front:navegador']])
    expect(d.problemas).toEqual([])
  })

  it('dá o tamanho de um cartão ao quadro de um mapa sem cartões, sem dizer que é vazio', () => {
    const semCartoes: Mapa = { versao: 1, zonas: [], componentes: [], ligacoes: [], fluxos: [] }
    expect(desenhar([lojaApi(semCartoes)], { quadros: true }).quadros).toEqual([
      { chave: 'quadro:api', appId: 'api', nome: 'loja-api', local: 'feat/pedidos', x: 0, y: 0, largura: 324, altura: 204, vazio: false },
    ])
  })

  it('casa o repositório com a pasta do app e, senão, com o nome dele, sem diferenciar maiúsculas', () => {
    const peloNome = entrada('nome', 'Loja API', null, { repositorio: 'servidor' })
    const pelaPasta = entrada('pasta', 'Outra', null, { repositorio: 'LOJA-API' })
    expect(desenhar([lojaFront(), peloNome, pelaPasta], { quadros: true }).setas[0]!.para).toBe('quadro:pasta')
    expect(desenhar([lojaFront(), peloNome], { quadros: true }).setas[0]!.para).toBe('quadro:nome')
  })

  it('deixa como cartão a referência a um repositório de fora do desenho', () => {
    const loja = mapaDaLoja({
      componentes: [
        ...mapaDaLoja().componentes,
        { id: 'pagamentos', nome: 'Pagamentos', coluna: 1, linha: 1, repositorio: 'loja-pagamentos' },
      ],
      ligacoes: [...mapaDaLoja().ligacoes, { de: 'navegador', para: 'pagamentos' }],
      fluxos: [
        {
          id: 'pagar',
          nome: 'Pagar',
          passos: [
            { em: 'navegador', texto: 'Você paga.' },
            { em: 'pagamentos', texto: 'A cobrança sai.', segue: 'cobrar' },
          ],
        },
      ],
    })
    const appDoRepositorio = (repositorio: string) => (repositorio === 'loja-pagamentos' ? 'pagamentos' : null)
    const d = desenhar([lojaFront(loja), lojaApi()], { quadros: true, appDoRepositorio })
    expect(d.cartoes.find((c) => c.chave === 'front:pagamentos')!.referencia).toEqual({
      repositorio: 'loja-pagamentos',
      appId: 'pagamentos',
    })
    expect(d.setas[1]).toMatchObject({ de: 'front:navegador', para: 'front:pagamentos' })
    expect(d.fluxos[0]!.passos[1]).toEqual({ em: 'front:pagamentos', texto: 'A cobrança sai. Continua no mapa de loja-pagamentos.' })
  })

  it('descarta a seta cujas pontas viram a mesma chave', () => {
    const loja = mapaDaLoja({
      componentes: [...mapaDaLoja().componentes, { id: 'admin', nome: 'Admin', coluna: 1, linha: 1, repositorio: 'loja-api' }],
      ligacoes: [...mapaDaLoja().ligacoes, { de: 'api', para: 'admin' }, { de: 'navegador', para: 'admin', tracejada: true }],
    })
    // Sem mapa na API, a seta entre as duas referências sai do quadro dela e chega nele mesmo.
    const d = desenhar([lojaFront(loja), lojaApi(null)], { quadros: true })
    expect(d.setas.map((s) => s.chave)).toEqual(['seta:front:0', 'seta:front:2'])
    expect(d.setas[1]).toMatchObject({ de: 'front:navegador', para: 'quadro:api', tracejada: true })
  })

  it('faz a seta que sai de uma referência resolvida sair do quadro e tira a que repete outra', () => {
    const d = desenhar([lojaFront(), lojaApi(apiQueResponde())], { quadros: true })
    // A loja → nginx sairia do quadro do front, mas o navegador (um cartão do front) já chega no nginx.
    expect(d.setas.map((s) => [s.chave, s.de, s.para])).toEqual([
      ['seta:front:0', 'front:navegador', 'api:nginx'],
      ['seta:api:0', 'api:nginx', 'api:api'],
      ['seta:api:1', 'api:api', 'api:postgres'],
    ])
    expect(d.problemas).toEqual([])
  })

  it('sem o front apontar para a API, a seta que sai da referência sai do quadro do front, sem aviso', () => {
    const soNavegador = mapaDaLoja({ componentes: [mapaDaLoja().componentes[0]!], ligacoes: [], fluxos: [] })
    const d = desenhar([lojaApi(apiQueResponde()), lojaFront(soNavegador)], { quadros: true })
    // A seta sai do cartão da loja: é o front que chama a API, então ele vem antes, mesmo sem cartão dela.
    expect(d.quadros.map((q) => q.appId)).toEqual(['front', 'api'])
    expect(d.setas[2]).toEqual({ chave: 'seta:api:2', de: 'quadro:front', para: 'api:nginx', saida: 'right', entrada: 'left' })
    expect(d.problemas).toEqual([])
  })

  it('ordena pelo sentido das setas: com cartão um do outro, quem chama vem antes, mesmo vindo depois', () => {
    // O front chega no cartão da API, e a API recebe a seta que sai do cartão do front: os dois dizem front → API.
    const d = desenhar([lojaApi(apiQueResponde()), lojaFront()], { quadros: true })
    expect(d.quadros.map((q) => q.appId)).toEqual(['front', 'api'])
  })

  it('a referência sem seta conta como chamada de quem tem o cartão', () => {
    const soNavegador = mapaDaLoja({ componentes: [mapaDaLoja().componentes[0]!], ligacoes: [], fluxos: [] })
    const d = desenhar([lojaFront(soNavegador), lojaApi(mapaQueVolta())], { quadros: true })
    expect(d.quadros.map((q) => q.appId)).toEqual(['api', 'front'])
  })

  it('segue a entrada que é outra referência até o mapa seguinte; a seta que sai dela sai do quadro', () => {
    const d = desenhar([lojaInfra(), lojaApi(apiAtrasDaBorda()), lojaFront(mapaDaLoja({ fluxos: [] }))], { quadros: true })
    // A chamada do front à API chega na borda da infra, que passa à API: a ordem é a do caminho da requisição.
    expect(d.quadros.map((q) => q.appId)).toEqual(['front', 'infra', 'api'])
    expect(d.cartoes.map((c) => c.chave)).toEqual(['front:navegador', 'infra:proxy', 'api:api'])
    expect(d.setas).toEqual([
      { chave: 'seta:front:0', de: 'front:navegador', para: 'infra:proxy', rotulo: '/api', saida: 'right', entrada: 'left' },
      { chave: 'seta:api:0', de: 'quadro:infra', para: 'api:api', saida: 'right', entrada: 'left' },
    ])
    expect(d.problemas).toEqual([])
  })

  it('descarta a seta que sai do quadro de um app e chega num cartão dele', () => {
    const loja = mapaDaLoja({
      componentes: [...mapaDaLoja().componentes, { id: 'admin', nome: 'Admin', coluna: 1, linha: 1, repositorio: 'loja-api' }],
      ligacoes: [...mapaDaLoja().ligacoes, { de: 'api', para: 'admin' }],
    })
    // A seta entre as duas referências à API sairia do quadro dela e chegaria no nginx, dentro dele mesmo.
    const d = desenhar([lojaFront(loja), lojaApi()], { quadros: true })
    expect(d.setas.map((s) => [s.chave, s.de, s.para])).toEqual([
      ['seta:front:0', 'front:navegador', 'api:nginx'],
      ['seta:api:0', 'api:nginx', 'api:api'],
      ['seta:api:1', 'api:api', 'api:postgres'],
    ])
  })

  it('junta numa só as setas que saem do mesmo quadro para o mesmo lugar, ficando a primeira', () => {
    const loja = mapaDaLoja({
      componentes: [...mapaDaLoja().componentes, { id: 'admin', nome: 'Admin', coluna: 1, linha: 1, repositorio: 'loja-api' }],
      ligacoes: [...mapaDaLoja().ligacoes, { de: 'api', para: 'navegador' }, { de: 'admin', para: 'navegador' }],
    })
    // As duas referências à API respondem ao navegador: as duas setas sairiam do quadro dela para ele.
    const d = desenhar([lojaFront(loja), lojaApi()], { quadros: true })
    expect(d.setas.map((s) => [s.chave, s.de, s.para])).toEqual([
      ['seta:front:0', 'front:navegador', 'api:nginx'],
      ['seta:front:1', 'quadro:api', 'front:navegador'],
      ['seta:api:0', 'api:nginx', 'api:api'],
      ['seta:api:1', 'api:api', 'api:postgres'],
    ])
  })
})

describe('o caminho dos fluxos pelos quadros', () => {
  it('anda pelas setas e, quando elas não bastam, também pelo quadro, com o trecho invisível no sentido dele', () => {
    const sozinho = desenhar([lojaFront()], { quadros: false })
    expect(caminhoNoDesenho(sozinho, 'front:navegador', 'front:api')).toEqual([
      { aresta: 'seta:front:0', de: 'front:navegador', para: 'front:api', volta: false },
    ])
    // O caso (a): o front não diz a entrada, e a seta que sairia do quadro dele repetia a do navegador.
    const d = desenhar([lojaFront(), lojaApi(apiQueResponde())], { quadros: true })
    expect(caminhoNoDesenho(d, 'quadro:front', 'api:nginx')).toEqual([
      { aresta: 'dentro:quadro:front:front:navegador', de: 'quadro:front', para: 'front:navegador', volta: false },
      { aresta: 'seta:front:0', de: 'front:navegador', para: 'api:nginx', volta: false },
    ])
    expect(caminhoNoDesenho(d, 'api:nginx', 'quadro:front')).toEqual([
      { aresta: 'seta:front:0', de: 'api:nginx', para: 'front:navegador', volta: true },
      { aresta: 'dentro:quadro:front:front:navegador', de: 'front:navegador', para: 'quadro:front', volta: true },
    ])
  })

  it('dentro de um quadro, anda pelas setas, sem cortar caminho pelo quadro', () => {
    const quatro = mapaDaLoja({
      componentes: [
        { id: 'navegador', nome: 'Navegador', coluna: 0, linha: 0 },
        { id: 'caddy', nome: 'Caddy', coluna: 1, linha: 0 },
        { id: 'nginx', nome: 'Nginx', coluna: 2, linha: 0 },
        { id: 'app', nome: 'App', coluna: 3, linha: 0 },
      ],
      ligacoes: [
        { de: 'navegador', para: 'caddy' },
        { de: 'caddy', para: 'nginx' },
        { de: 'nginx', para: 'app' },
      ],
      fluxos: [],
    })
    const d = desenhar([lojaFront(quatro)], { quadros: true })
    expect(caminhoNoDesenho(d, 'front:navegador', 'front:app')!.map((t) => t.aresta)).toEqual([
      'seta:front:0',
      'seta:front:1',
      'seta:front:2',
    ])
  })

  it('avisa da seta que falta entre dois cartões do mesmo app também no mapa juntado', () => {
    const gravar: Fluxo = {
      id: 'gravar',
      nome: 'Gravar',
      passos: [
        { em: 'postgres', texto: 'O pedido fica no Postgres.' },
        { em: 'fila', texto: 'O aviso vai para a fila.' },
      ],
    }
    const comFila = mapaDaApi({
      componentes: [...mapaDaApi().componentes, { id: 'fila', nome: 'Fila', coluna: 3, linha: 0 }],
      fluxos: [...mapaDaApi().fluxos, gravar],
    })
    // Pelo quadro, o postgres chegaria na fila (cartão → quadro → cartão), mas dois trechos invisíveis seguidos
    // não valem.
    expect(desenhar([lojaApi(comFila)], { quadros: false }).problemas).toEqual([
      aviso('No fluxo Gravar, não há caminho de Postgres até Fila'),
    ])
    expect(desenhar([lojaFront(), lojaApi(comFila)], { quadros: true }).problemas).toEqual([
      avisoDe('api', 'loja-api: No fluxo Gravar, não há caminho de Postgres até Fila'),
    ])
  })

  it('acha o caminho do proxy à API pelo quadro da infra, na cadeia', () => {
    const criarPedido: Fluxo = {
      id: 'criar-pedido',
      nome: 'Criar o pedido',
      passos: [
        { em: 'borda', texto: 'O pedido chega pela borda.' },
        { em: 'api', texto: 'A API grava o pedido.' },
      ],
    }
    const api = { ...apiAtrasDaBorda(), fluxos: [criarPedido] }
    const d = desenhar([lojaFront(), lojaApi(api), lojaInfra()], { quadros: true })
    // A seta chega no proxy, e a borda → api sai do quadro da infra: o quadro liga os dois.
    expect(d.fluxos[0]!.passos.map((p) => p.em)).toEqual(['front:navegador', 'infra:proxy', 'api:api', 'front:navegador'])
    expect(caminhoNoDesenho(d, 'infra:proxy', 'api:api')!.map((t) => [t.aresta, t.volta])).toEqual([
      ['dentro:quadro:infra:infra:proxy', true],
      ['seta:api:0', false],
    ])
    expect(d.problemas).toEqual([])
  })

  it('acha o caminho do quadro do front até o nginx, pelo navegador', () => {
    const responder: Fluxo = {
      id: 'responder',
      nome: 'Responder',
      passos: [
        { em: 'loja', texto: 'A loja manda o pedido.' },
        { em: 'nginx', texto: 'O Nginx recebe o pedido.' },
      ],
    }
    const d = desenhar([lojaFront(), lojaApi(apiQueResponde({ fluxos: [...mapaDaApi().fluxos, responder] }))], { quadros: true })
    // O front não diz a entrada: o passo na loja vai para o quadro dele, e a seta repetida do quadro saiu.
    expect(d.fluxos[2]).toMatchObject({ chave: 'api:responder', passos: [{ em: 'quadro:front' }, { em: 'api:nginx' }] })
    expect(d.problemas).toEqual([])
  })
})

describe('os problemas do desenho', () => {
  it('põe o nome do app na frente dos problemas da grade, só no mapa juntado', () => {
    const colidindo = mapaDaApi({
      componentes: [...mapaDaApi().componentes, { id: 'redis', nome: 'Redis', coluna: 2, linha: 0 }],
    })
    expect(desenhar([lojaApi(colidindo)], { quadros: false }).problemas).toEqual([
      aviso('"postgres" e "redis" estão na mesma célula (2, 0)'),
    ])
    expect(desenhar([lojaFront(), lojaApi(colidindo)], { quadros: true }).problemas).toEqual([
      avisoDe('api', 'loja-api: "postgres" e "redis" estão na mesma célula (2, 0)'),
    ])
  })

  it('deixa na entrada da API o passo que não se expande e avisa do fluxo que não existe', () => {
    const comprar: Fluxo = {
      id: 'comprar',
      nome: 'Fechar a compra',
      passos: [
        { em: 'navegador', texto: 'Você confirma o carrinho.' },
        { em: 'api', texto: 'O pedido vai para a API.', segue: 'pagar' },
        { em: 'api', texto: 'A API responde.' },
      ],
    }
    const d = desenhar([lojaFront(mapaDaLoja({ fluxos: [comprar] })), lojaApi()], { quadros: true })
    expect(d.fluxos[0]!.passos).toEqual([
      { em: 'front:navegador', texto: 'Você confirma o carrinho.' },
      { em: 'api:nginx', texto: 'O pedido vai para a API.' },
      { em: 'api:nginx', texto: 'A API responde.' },
    ])
    expect(d.problemas).toEqual([avisoDe('front', 'loja-front: O fluxo Fechar a compra segue "pagar", que não existe no mapa de loja-api')])
  })

  it('avisa do segue que volta para o próprio fluxo e para ali, sem laço infinito', () => {
    const d = desenhar([lojaFront(mapaDaLoja({ entrada: 'navegador' })), lojaApi(mapaQueVolta())], { quadros: true })
    expect(d.fluxos.map((f) => f.passos.map((p) => [p.em, p.texto]))).toEqual([
      [
        ['front:navegador', 'Você confirma o carrinho.'],
        ['api:nginx', 'O Nginx recebe o pedido.'],
        ['front:navegador', 'A resposta volta para a loja.'],
        ['front:navegador', 'A tela de obrigado mostra o número do pedido.'],
      ],
      [
        ['api:nginx', 'O Nginx recebe o pedido.'],
        ['front:navegador', 'Você confirma o carrinho.'],
        ['api:nginx', 'O pedido vai para a API.'],
        ['front:navegador', 'A tela de obrigado mostra o número do pedido.'],
      ],
    ])
    expect(d.problemas).toEqual([
      avisoDe('front', 'loja-front: O fluxo Fechar a compra volta para ele mesmo pelo segue'),
      avisoDe('api', 'loja-api: O fluxo Criar o pedido volta para ele mesmo pelo segue'),
    ])
  })

  it('não repete o aviso de um fluxo que também aparece dentro de outro', () => {
    // O criar-pedido segue para um "agradecer" que a loja não tem. Ele é expandido sozinho e dentro do
    // "Fechar a compra"; o aviso sai uma vez.
    const d = desenhar([lojaFront(mapaDaLoja({ entrada: 'navegador' })), lojaApi(mapaQueVolta('agradecer'))], { quadros: true })
    expect(d.problemas).toEqual([avisoDe('api', 'loja-api: O fluxo Criar o pedido segue "agradecer", que não existe no mapa de loja-front')])
  })

  it('avisa do passo sem caminho pelas setas, com o nome do componente ou do app', () => {
    const semSetas = mapaDaLoja({ ligacoes: [] })
    expect(desenhar([lojaFront(semSetas)], { quadros: false }).problemas).toEqual([
      aviso('No fluxo Fechar a compra, não há caminho de Navegador até API da loja'),
      aviso('No fluxo Fechar a compra, não há caminho de API da loja até Navegador'),
    ])
    expect(desenhar([lojaFront(semSetas), lojaApi(null)], { quadros: true }).problemas).toEqual([
      avisoDe('front', 'loja-front: No fluxo Fechar a compra, não há caminho de Navegador até loja-api'),
      avisoDe('front', 'loja-front: No fluxo Fechar a compra, não há caminho de loja-api até Navegador'),
    ])
  })
})
