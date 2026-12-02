import { describe, expect, it } from 'vitest'
import { conferirApp, conferirSubgrupo, type MapaAConferir } from './validar'

const PASTA_DA_API = 'D:\\projetos\\loja-api'
const PASTA_DO_FRONT = 'D:\\projetos\\loja-front'

// A loja-api fictícia: o nginx chama a API, que grava no banco, e dois fluxos.
const mapaDaApi = (extra: object = {}) => ({
  versao: 1,
  componentes: [
    { id: 'nginx', nome: 'Nginx', icone: 'gauge', coluna: 0, linha: 0 },
    { id: 'api', nome: 'API', icone: 'server', coluna: 1, linha: 0 },
    { id: 'banco', nome: 'Banco', icone: 'database', coluna: 2, linha: 0 },
  ],
  ligacoes: [
    { de: 'nginx', para: 'api' },
    { de: 'api', para: 'banco' },
  ],
  fluxos: [
    {
      id: 'ler',
      nome: 'Ler',
      passos: [
        { em: 'nginx', texto: 'O pedido chega.' },
        { em: 'banco', texto: 'A API lê no banco.' },
      ],
    },
    {
      id: 'gravar',
      nome: 'Gravar',
      passos: [
        { em: 'api', texto: 'A API valida.' },
        { em: 'banco', texto: 'E grava.' },
      ],
    },
  ],
  ...extra,
})

// A loja-front fictícia: o navegador chama a API, que mora no outro repositório.
const mapaDoFront = {
  versao: 1,
  componentes: [
    { id: 'navegador', nome: 'Navegador', icone: 'laptop', coluna: 0, linha: 0 },
    { id: 'api', nome: 'API da loja', icone: 'server', coluna: 1, linha: 0, repositorio: 'loja-api' },
  ],
  ligacoes: [{ de: 'navegador', para: 'api' }],
  fluxos: [
    {
      id: 'comprar',
      nome: 'Comprar',
      passos: [
        { em: 'navegador', texto: 'Você confirma o carrinho.' },
        { em: 'api', texto: 'O pedido vai para a API.', segue: 'gravar' },
        { em: 'navegador', texto: 'A tela de obrigado.' },
      ],
    },
  ],
}

const daApi = (conteudo: object | string = mapaDaApi()): MapaAConferir => ({
  id: 'a2',
  nome: 'loja-api',
  pasta: PASTA_DA_API,
  repositorio: 'loja-api',
  arquivo: { estado: 'lido', texto: typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo) },
})

const doFront = (conteudo: object = mapaDoFront): MapaAConferir => ({
  id: 'a1',
  nome: 'loja-front',
  pasta: PASTA_DO_FRONT,
  repositorio: 'loja-front',
  arquivo: { estado: 'lido', texto: JSON.stringify(conteudo) },
})

const AUSENTE_NO_FRONT =
  'Não há docs/arquitetura.json em D:\\projetos\\loja-front. Para criar, peça ao Claude Code (a skill vlauncher-arquitetura).'

describe('conferirApp', () => {
  it('sem erro nem aviso, conta o que o mapa tem', () => {
    expect(conferirApp(daApi())).toEqual({
      ok: true,
      texto: 'ok: 3 componentes, 2 ligações, 2 fluxos.',
      dados: { pasta: PASTA_DA_API, componentes: 3, ligacoes: 2, fluxos: 2, problemas: [] },
    })
  })

  it('no singular quando é um', () => {
    const pequeno = mapaDaApi({
      componentes: mapaDaApi().componentes.slice(0, 2),
      ligacoes: [{ de: 'nginx', para: 'api' }],
      fluxos: [{ id: 'ler', nome: 'Ler', passos: [{ em: 'nginx', texto: 'O pedido chega.' }] }],
    })
    expect(conferirApp(daApi(pequeno)).texto).toBe('ok: 2 componentes, 1 ligação, 1 fluxo.')
    const sozinho = { versao: 1, componentes: [{ id: 'api', nome: 'API' }] }
    expect(conferirApp(daApi(sozinho)).texto).toBe('ok: 1 componente, 0 ligações, 0 fluxos.')
  })

  it('os avisos do lerMapa e depois os do desenhar vêm numa lista, e continua ok', () => {
    const comAvisos = mapaDaApi({
      componentes: [...mapaDaApi().componentes, { id: 'fila', nome: 'Fila', icone: 'foguete', coluna: 2, linha: 0 }],
      fluxos: [
        ...mapaDaApi().fluxos,
        {
          id: 'avisar',
          nome: 'Avisar',
          passos: [
            { em: 'api', texto: 'A API manda o aviso.' },
            { em: 'fila', texto: 'Ele espera na fila.' },
          ],
        },
      ],
    })
    const avisos = [
      'O componente "fila" usa o ícone "foguete", que não está na lista; vai para a caixa',
      '"banco" e "fila" estão na mesma célula (2, 0)',
      'No fluxo Avisar, não há caminho de API até Fila',
    ]
    expect(conferirApp(daApi(comAvisos))).toEqual({
      ok: true,
      texto: ['ok: 4 componentes, 2 ligações, 3 fluxos.', '', 'Avisos:', ...avisos.map((a) => `  - ${a}`)].join('\n'),
      dados: {
        pasta: PASTA_DA_API,
        componentes: 4,
        ligacoes: 2,
        fluxos: 3,
        problemas: avisos.map((texto) => ({ tipo: 'aviso', texto })),
      },
    })
  })

  it('o rótulo longo aparece nos avisos, e continua ok', () => {
    const comRotulo = mapaDaApi({ ligacoes: [{ de: 'nginx', para: 'api', rotulo: 'sobe o slot ocioso de hora em hora' }, { de: 'api', para: 'banco' }] })
    expect(conferirApp(daApi(comRotulo))).toMatchObject({
      ok: true,
      texto: [
        'ok: 3 componentes, 2 ligações, 2 fluxos.',
        '',
        'Avisos:',
        '  - O rótulo "sobe o slot ocioso de hora em hora" da ligação de "nginx" para "api" é longo: até 24 caracteres cabem no vão entre as colunas',
      ].join('\n'),
    })
  })

  it('com erro, ok: false: o erro diz quantos, e o texto lista os erros e depois os avisos', () => {
    const quebrado = mapaDaApi({
      componentes: [
        ...mapaDaApi().componentes,
        { id: 'api', nome: 'Outra API' },
        { id: 'cache', nome: 'Cache', icone: 'foguete', coluna: 2, linha: 0 },
      ],
      ligacoes: [...mapaDaApi().ligacoes, { de: 'api', para: 'fila' }],
    })
    const repetido = 'O componente "api" está repetido; vale o primeiro'
    const icone = 'O componente "cache" usa o ícone "foguete", que não está na lista; vai para a caixa'
    const ligacao = 'A ligação de "api" para "fila" cita "fila", que não existe; ela ficou de fora'
    // Com o mapa lido, mesmo com erro, o desenhar roda: a célula repetida é dele.
    const celula = '"banco" e "cache" estão na mesma célula (2, 0)'
    expect(conferirApp(daApi(quebrado))).toEqual({
      ok: false,
      erro: 'O docs/arquitetura.json de loja-api tem 2 erros.',
      texto: ['Erros:', `  - ${repetido}`, `  - ${ligacao}`, '', 'Avisos:', `  - ${icone}`, `  - ${celula}`].join('\n'),
      dados: {
        pasta: PASTA_DA_API,
        componentes: 4,
        ligacoes: 2,
        fluxos: 2,
        problemas: [
          { tipo: 'erro', texto: repetido },
          { tipo: 'aviso', texto: icone },
          { tipo: 'erro', texto: ligacao },
          { tipo: 'aviso', texto: celula },
        ],
      },
    })
  })

  it('um erro só, no singular, e sem avisos o texto só tem os erros', () => {
    const repetido = mapaDaApi({ componentes: [...mapaDaApi().componentes, { id: 'banco', nome: 'Outro banco' }] })
    const r = conferirApp(daApi(repetido))
    expect(r.ok).toBe(false)
    expect(r.erro).toBe('O docs/arquitetura.json de loja-api tem 1 erro.')
    expect(r.texto).toBe('Erros:\n  - O componente "banco" está repetido; vale o primeiro')
  })

  it('o JSON que não abre é um erro, sem nada para desenhar', () => {
    const r = conferirApp(daApi('{ "versao": 1, '))
    expect(r.ok).toBe(false)
    expect(r.erro).toBe('O docs/arquitetura.json de loja-api tem 1 erro.')
    expect(r.texto).toMatch(/^Erros:\n {2}- O JSON não abre/)
    expect(r.dados).toEqual({
      pasta: PASTA_DA_API,
      componentes: 0,
      ligacoes: 0,
      fluxos: 0,
      problemas: [{ tipo: 'erro', texto: expect.stringMatching(/^O JSON não abre/) }],
    })
  })

  it('sem o arquivo, diz onde procurou e como criar', () => {
    expect(conferirApp({ ...doFront(), arquivo: { estado: 'ausente' } })).toEqual({ ok: false, erro: AUSENTE_NO_FRONT })
  })

  it('a pasta que sumiu e o arquivo que o núcleo recusou', () => {
    expect(conferirApp({ ...daApi(), arquivo: { estado: 'pastaSumiu' } })).toEqual({
      ok: false,
      erro: 'A pasta D:\\projetos\\loja-api não existe.',
    })
    expect(conferirApp({ ...daApi(), arquivo: { estado: 'falhou', erro: 'O docs/arquitetura.json passa de 1 MB.' } })).toEqual({
      ok: false,
      erro: 'O docs/arquitetura.json passa de 1 MB.',
    })
  })
})

describe('conferirSubgrupo', () => {
  it('um bloco para cada app e, no fim, os mapas juntos', () => {
    const r = conferirSubgrupo('loja', [doFront(), daApi(mapaDaApi({ entrada: 'nginx' }))])
    expect(r).toEqual({
      ok: true,
      texto: [
        'Subgrupo loja: loja-front, loja-api.',
        '',
        'loja-front:',
        '  ok: 2 componentes, 1 ligação, 1 fluxo.',
        '',
        'loja-api:',
        '  ok: 3 componentes, 2 ligações, 2 fluxos.',
        '',
        'Os mapas juntos:',
        '  ok, sem avisos.',
      ].join('\n'),
      dados: {
        apps: [
          {
            app: 'loja-front',
            ok: true,
            erro: null,
            dados: { pasta: PASTA_DO_FRONT, componentes: 2, ligacoes: 1, fluxos: 1, problemas: [] },
          },
          {
            app: 'loja-api',
            ok: true,
            erro: null,
            dados: { pasta: PASTA_DA_API, componentes: 3, ligacoes: 2, fluxos: 2, problemas: [] },
          },
        ],
        problemas: [],
      },
    })
  })

  it('a referência sem a entrada do outro mapa e os avisos da grade saem no fim, com o nome do app', () => {
    const comCelulaRepetida = mapaDaApi({
      componentes: [...mapaDaApi().componentes, { id: 'fila', nome: 'Fila', icone: 'inbox', coluna: 2, linha: 0 }],
    })
    const r = conferirSubgrupo('loja', [doFront(), daApi(comCelulaRepetida)])
    const avisos = [
      'loja-api: "banco" e "fila" estão na mesma célula (2, 0)',
      'loja-api: O mapa não diz a entrada: a seta de Navegador, de loja-front, chega no quadro',
    ]
    expect(r.ok).toBe(true)
    expect(r.texto).toBe(
      [
        'Subgrupo loja: loja-front, loja-api.',
        '',
        'loja-front:',
        '  ok: 2 componentes, 1 ligação, 1 fluxo.',
        '',
        'loja-api:',
        '  ok: 4 componentes, 2 ligações, 2 fluxos.',
        '',
        'Os mapas juntos:',
        '  Avisos:',
        ...avisos.map((a) => `    - ${a}`),
      ].join('\n'),
    )
    expect(r.dados).toMatchObject({ problemas: avisos.map((texto) => ({ tipo: 'aviso', texto })) })
  })

  it('com um app sem mapa e outro com erro, ok: false, e cada bloco diz o seu', () => {
    const repetido = mapaDaApi({ componentes: [...mapaDaApi().componentes, { id: 'banco', nome: 'Outro banco' }] })
    const r = conferirSubgrupo('loja', [{ ...doFront(), arquivo: { estado: 'ausente' } }, daApi(repetido)])
    expect(r).toEqual({
      ok: false,
      erro: '2 apps de loja não passaram na conferência.',
      texto: [
        'Subgrupo loja: loja-front, loja-api.',
        '',
        'loja-front:',
        `  ${AUSENTE_NO_FRONT}`,
        '',
        'loja-api:',
        '  O docs/arquitetura.json de loja-api tem 1 erro.',
        '  Erros:',
        '    - O componente "banco" está repetido; vale o primeiro',
        '',
        'Os mapas juntos:',
        '  ok, sem avisos.',
      ].join('\n'),
      dados: {
        apps: [
          { app: 'loja-front', ok: false, erro: AUSENTE_NO_FRONT, dados: null },
          {
            app: 'loja-api',
            ok: false,
            erro: 'O docs/arquitetura.json de loja-api tem 1 erro.',
            dados: {
              pasta: PASTA_DA_API,
              componentes: 3,
              ligacoes: 2,
              fluxos: 2,
              problemas: [{ tipo: 'erro', texto: 'O componente "banco" está repetido; vale o primeiro' }],
            },
          },
        ],
        problemas: [],
      },
    })
  })

  it('um app só com problema, no singular', () => {
    const r = conferirSubgrupo('loja', [doFront(), { ...daApi(), arquivo: { estado: 'pastaSumiu' } }])
    expect(r.ok).toBe(false)
    expect(r.erro).toBe('Um app de loja não passou na conferência.')
    expect(r.texto).toContain('loja-api:\n  A pasta D:\\projetos\\loja-api não existe.')
  })

  it('sem nenhum mapa lido, não há o que juntar', () => {
    const r = conferirSubgrupo('loja', [
      { ...doFront(), arquivo: { estado: 'ausente' } },
      { ...daApi(), arquivo: { estado: 'ausente' } },
    ])
    expect(r.ok).toBe(false)
    expect(r.texto).not.toContain('Os mapas juntos')
    expect(r.dados).toMatchObject({ problemas: [] })
  })
})
