import { describe, expect, it } from 'vitest'
import { desenhar } from '../../lib/arquitetura/desenho'
import type { Mapa } from '../../lib/arquitetura/formato'
import type { App, Config, LeituraDoMapa } from '../../lib/tipos'
import {
  CARREGANDO,
  aplicarLeitura,
  appDoRepositorio,
  conhecidoDe,
  dataDoMapa,
  entradasDoDesenho,
  falhaNaLeitura,
  lugarNoMapa,
  problemasDoApp,
  situacaoDoApp,
  type MapaDoApp,
} from './mapas'

const app = (id: string, nome: string, pasta: string, extra: Partial<App> = {}): App => ({ id, nome, pasta, variacoes: [], ...extra })

const front = app('f1', 'Vitrine', 'D:\\projetos\\vitrine-web')
const api = app('b1', 'Cobranças', 'D:\\projetos\\cobrancas-api', {
  pastaAtual: 'D:\\projetos\\cobrancas-api\\.claude\\worktrees\\novo-gateway',
  localAtual: 'feat/novo-gateway',
})
const config: Config = { versao: 1, tema: 'escuro', grupos: [{ id: 'g1', nome: 'Trabalho', apps: [front, api] }] }

const mapa = (extra: Partial<Mapa> = {}): Mapa => ({
  versao: 1,
  zonas: [],
  componentes: [{ id: 'web', nome: 'Web' }],
  ligacoes: [],
  fluxos: [],
  ...extra,
})
const lido = (m: unknown, modificado: number): LeituraDoMapa => ({
  estado: 'lido',
  texto: typeof m === 'string' ? m : JSON.stringify(m),
  modificado,
})

describe('a leitura do mapa', () => {
  it('confere o texto lido e guarda a data', () => {
    const depois = aplicarLeitura(CARREGANDO, lido(mapa({ resumo: 'A vitrine.' }), 1000))
    expect(depois.leitura).toBe('lido')
    expect(depois.modificado).toBe(1000)
    expect(depois.ultimaBoa?.resumo).toBe('A vitrine.')
    expect(depois.conferido?.problemas).toEqual([])
  })

  it('igual não muda nada, nem o objeto', () => {
    const antes = aplicarLeitura(CARREGANDO, lido(mapa(), 1000))
    expect(aplicarLeitura(antes, { estado: 'igual' })).toBe(antes)
  })

  it('o JSON quebrado mantém a última versão boa, com os problemas do texto novo', () => {
    const bom = aplicarLeitura(CARREGANDO, lido(mapa({ nome: 'Bom' }), 1000))
    const quebrado = aplicarLeitura(bom, lido('{ "versao": 1,', 2000))
    expect(quebrado.ultimaBoa?.nome).toBe('Bom')
    expect(quebrado.modificado).toBe(2000)
    expect(quebrado.conferido?.mapa).toBeNull()
    expect(quebrado.conferido?.problemas[0]?.tipo).toBe('erro')
  })

  it('sem o arquivo, ou sem a pasta, esquece o mapa; a mesma resposta de novo não muda o objeto', () => {
    const bom = aplicarLeitura(CARREGANDO, lido(mapa(), 1000))
    const ausente = aplicarLeitura(bom, { estado: 'ausente' })
    expect(ausente).toEqual({ leitura: 'ausente', conferido: null, ultimaBoa: null, modificado: null })
    expect(aplicarLeitura(ausente, { estado: 'ausente' })).toBe(ausente)
    expect(aplicarLeitura(ausente, { estado: 'pastaSumiu' }).leitura).toBe('pastaSumiu')
  })

  it('o erro do núcleo guarda a mensagem e o resto; depois dele, a próxima pergunta vai sem a data', () => {
    const bom = aplicarLeitura(CARREGANDO, lido(mapa(), 1000))
    expect(conhecidoDe(bom)).toBe(1000)
    const erro = falhaNaLeitura(bom, 'O docs/arquitetura.json passa de 1 MB.')
    expect(erro.leitura).toBe('erro')
    expect(erro.erro).toBe('O docs/arquitetura.json passa de 1 MB.')
    expect(erro.ultimaBoa).toBe(bom.ultimaBoa)
    expect(conhecidoDe(erro)).toBeNull()
    expect(falhaNaLeitura(erro, 'O docs/arquitetura.json passa de 1 MB.')).toBe(erro)
    expect(falhaNaLeitura(CARREGANDO, new Error('sem acesso')).erro).toBe('sem acesso')
  })
})

describe('o que o canvas de um app mostra', () => {
  it('a versão boa vira desenho, mesmo com o arquivo quebrado ou ilegível agora', () => {
    const bom = aplicarLeitura(CARREGANDO, lido(mapa(), 1000))
    expect(situacaoDoApp(bom)).toEqual({ tipo: 'desenho' })
    expect(situacaoDoApp(aplicarLeitura(bom, lido('{', 2000)))).toEqual({ tipo: 'desenho' })
    expect(situacaoDoApp(falhaNaLeitura(bom, 'falhou'))).toEqual({ tipo: 'desenho' })
  })

  it('sem versão boa, o porquê', () => {
    expect(situacaoDoApp(CARREGANDO)).toEqual({ tipo: 'carregando' })
    expect(situacaoDoApp(aplicarLeitura(CARREGANDO, { estado: 'ausente' }))).toEqual({ tipo: 'ausente' })
    expect(situacaoDoApp(aplicarLeitura(CARREGANDO, { estado: 'pastaSumiu' }))).toEqual({ tipo: 'pastaSumiu' })
    expect(situacaoDoApp(falhaNaLeitura(CARREGANDO, 'Não consegui ler.'))).toEqual({ tipo: 'erro', mensagem: 'Não consegui ler.' })
    const lista = situacaoDoApp(aplicarLeitura(CARREGANDO, lido('[]', 1000)))
    expect(lista).toEqual({ tipo: 'quebrado', problema: 'O arquivo precisa ser um objeto JSON' })
  })
})

describe('de onde vem cada mapa', () => {
  it('da pasta escolhida em "Onde rodar" ou, se o vl veio de uma worktree, dela', () => {
    expect(lugarNoMapa(front, { tipo: 'app', id: 'f1' })).toEqual({ pasta: 'D:\\projetos\\vitrine-web', local: 'pasta principal' })
    expect(lugarNoMapa(api, { tipo: 'app', id: 'b1' })).toEqual({ pasta: api.pastaAtual, local: 'feat/novo-gateway' })
    const daWorktree = { pasta: 'D:\\projetos\\vitrine-web\\.claude\\worktrees\\checkout', local: 'feat/checkout' }
    expect(lugarNoMapa(front, { tipo: 'app', id: 'f1', pastas: { f1: daWorktree } })).toEqual(daWorktree)
  })

  it('a entrada do desenho leva o local, a pasta principal e a última versão boa', () => {
    const mapas: Record<string, MapaDoApp> = { b1: aplicarLeitura(CARREGANDO, lido(mapa(), 1000)) }
    const entradas = entradasDoDesenho([front, api], { tipo: 'subgrupo', id: 's1' }, mapas)
    expect(entradas.map(({ appId, local, repositorio }) => ({ appId, local, repositorio }))).toEqual([
      { appId: 'f1', local: 'pasta principal', repositorio: 'vitrine-web' },
      { appId: 'b1', local: 'feat/novo-gateway', repositorio: 'cobrancas-api' },
    ])
    expect(entradas[0]?.mapa).toBeNull()
    expect(entradas[1]?.mapa).toBe(mapas.b1?.ultimaBoa)
  })

  it('o repositório de uma referência acha o app pela pasta principal e, senão, pelo nome', () => {
    expect(appDoRepositorio(config, 'cobrancas-api')).toBe('b1')
    expect(appDoRepositorio(config, 'Cobranças')).toBe('b1')
    expect(appDoRepositorio(config, 'vitrine')).toBe('f1')
    expect(appDoRepositorio(config, 'outro-repo')).toBeNull()
    expect(appDoRepositorio(config, ' ')).toBeNull()
  })
})

describe('os problemas de um app', () => {
  it('juntam os do arquivo e os do desenho, sem o nome do app na frente', () => {
    const comAviso = lido(mapa({ componentes: [{ id: 'web', nome: 'Web', icone: 'foguete' }] }), 1000)
    const mapas = { f1: aplicarLeitura(CARREGANDO, comAviso) }
    const desenho = desenhar(entradasDoDesenho([front], { tipo: 'app', id: 'f1' }, mapas), { quadros: false })
    expect(problemasDoApp(front, mapas.f1, desenho, false).map((p) => p.texto)).toEqual([
      'O componente "web" usa o ícone "foguete", que não está na lista; vai para a caixa',
    ])
  })

  it('no subgrupo, cada app fica com os problemas do desenho que levam o nome dele', () => {
    const colidindo = mapa({ componentes: [{ id: 'a', nome: 'A', coluna: 0, linha: 0 }, { id: 'b', nome: 'B', coluna: 0, linha: 0 }] })
    const mapas = { f1: aplicarLeitura(CARREGANDO, lido(mapa(), 1000)), b1: aplicarLeitura(CARREGANDO, lido(colidindo, 1000)) }
    const desenho = desenhar(entradasDoDesenho([front, api], { tipo: 'subgrupo', id: 's1' }, mapas), { quadros: true })
    expect(desenho.problemas.map((p) => p.texto)).toEqual([expect.stringMatching(/^Cobranças: /)])
    expect(problemasDoApp(front, mapas.f1, desenho, true)).toEqual([])
    expect(problemasDoApp(api, mapas.b1, desenho, true).map((p) => p.texto)).toEqual([desenho.problemas[0]!.texto.slice('Cobranças: '.length)])
  })

  it('no subgrupo, separa pelo appId quando ele vem (e sem ele, pelo nome na frente); o appId não sai', () => {
    const desenho = desenhar([], { quadros: true })
    desenho.problemas.push(
      // O texto cita a Vitrine, mas o mapa que precisa mudar é o da Cobranças.
      { tipo: 'aviso', texto: 'Cobranças: O mapa não diz a entrada: a seta de Web, de Vitrine, chega no quadro', appId: 'b1' },
      { tipo: 'aviso', texto: 'Vitrine: Um aviso sem o appId' },
    )
    expect(problemasDoApp(api, undefined, desenho, true)).toEqual([
      { tipo: 'aviso', texto: 'O mapa não diz a entrada: a seta de Web, de Vitrine, chega no quadro' },
    ])
    expect(problemasDoApp(front, undefined, desenho, true)).toEqual([{ tipo: 'aviso', texto: 'Um aviso sem o appId' }])
  })

  it('o erro do arquivo que não abre fica de fora (a faixa da leitura ou a página o mostram)', () => {
    const bom = aplicarLeitura(CARREGANDO, lido(mapa(), 1000))
    const quebrado = aplicarLeitura(bom, lido('{', 2000))
    const desenho = desenhar(entradasDoDesenho([front], { tipo: 'app', id: 'f1' }, { f1: quebrado }), { quadros: false })
    expect(problemasDoApp(front, quebrado, desenho, false)).toEqual([])
  })
})

describe('a data do "atualizado há"', () => {
  const situacao = { commit: 'a1b2c3d', data: 1_700_000_000, editando: false, mudaram: [] }

  it('é a do último commit do mapa, em milissegundos', () => {
    expect(dataDoMapa(1_800_000_000_000, situacao)).toBe(1_700_000_000_000)
  })

  it('é a de modificação com o arquivo sendo editado, sem commit, sem git ou antes de o git responder', () => {
    expect(dataDoMapa(1_800_000_000_000, { ...situacao, editando: true })).toBe(1_800_000_000_000)
    expect(dataDoMapa(1_800_000_000_000, { ...situacao, commit: null, data: null })).toBe(1_800_000_000_000)
    expect(dataDoMapa(1_800_000_000_000, null)).toBe(1_800_000_000_000)
    expect(dataDoMapa(1_800_000_000_000, undefined)).toBe(1_800_000_000_000)
  })

  it('sem arquivo, nenhuma', () => {
    expect(dataDoMapa(null, situacao)).toBeNull()
  })
})
