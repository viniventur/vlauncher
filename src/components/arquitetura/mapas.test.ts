import { describe, expect, it } from 'vitest'
import { desenhar } from '../../lib/arquitetura/desenho'
import type { Mapa } from '../../lib/arquitetura/formato'
import type { App, Config, LeituraDoMapa } from '../../lib/tipos'
import {
  CARREGANDO,
  aplicarLeitura,
  appDoRepositorio,
  conhecidoDe,
  entradasDoDesenho,
  falhaNaLeitura,
  lugarNoMapa,
  problemasDosMapas,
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

describe('os problemas', () => {
  it('juntam os do arquivo e os do desenho; no subgrupo, com o nome do app', () => {
    const comAviso = lido(mapa({ componentes: [{ id: 'web', nome: 'Web', icone: 'foguete' }] }), 1000)
    const mapas = { f1: aplicarLeitura(CARREGANDO, comAviso) }
    const desenho = desenhar(entradasDoDesenho([front], { tipo: 'app', id: 'f1' }, mapas), { quadros: false })
    const textos = (juntar: boolean) => problemasDosMapas([front], mapas, desenho, juntar).map((p) => p.texto)
    expect(textos(false)).toEqual(['O componente "web" usa o ícone "foguete", que não está na lista; vai para a caixa'])
    expect(textos(true)).toEqual(['Vitrine: O componente "web" usa o ícone "foguete", que não está na lista; vai para a caixa'])
  })
})
