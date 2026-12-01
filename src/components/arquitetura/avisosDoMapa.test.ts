import { describe, expect, it } from 'vitest'
import { desenhar } from '../../lib/arquitetura/desenho'
import type { Mapa, Problema } from '../../lib/arquitetura/formato'
import type { App, LeituraDoMapa, SituacaoDoMapa } from '../../lib/tipos'
import {
  avisosDaFaixa,
  chaveDeDispensa,
  errosPrimeiro,
  rotuloDosProblemas,
  textoDoArquivoQuebrado,
  textoDoMapaVelho,
  type AppNaFaixa,
  type OpcoesDaFaixa,
} from './avisosDoMapa'
import { CARREGANDO, aplicarLeitura, entradasDoDesenho, falhaNaLeitura, type MapaDoApp } from './mapas'

const erro = (texto: string): Problema => ({ tipo: 'erro', texto })
const aviso = (texto: string): Problema => ({ tipo: 'aviso', texto })

describe('o texto do mapa velho', () => {
  it('diz até três nomes; mais que isso, dois e "mais N"', () => {
    expect(textoDoMapaVelho(['docker-compose.yml'])).toBe('Pode estar desatualizado: docker-compose.yml mudou depois do mapa.')
    expect(textoDoMapaVelho(['docker-compose.yml', '.env.example'])).toBe(
      'Pode estar desatualizado: docker-compose.yml e .env.example mudaram depois do mapa.',
    )
    expect(textoDoMapaVelho(['a.yml', 'Dockerfile', 'fly.toml'])).toBe('Pode estar desatualizado: a.yml, Dockerfile e fly.toml mudaram depois do mapa.')
    expect(textoDoMapaVelho(['a.yml', 'Dockerfile', 'fly.toml', 'main.tf'])).toBe(
      'Pode estar desatualizado: a.yml, Dockerfile e mais 2 mudaram depois do mapa.',
    )
    expect(textoDoMapaVelho(['a', 'b', 'c', 'd', 'e', 'f'])).toBe('Pode estar desatualizado: a, b e mais 4 mudaram depois do mapa.')
  })
})

describe('os problemas', () => {
  it('contam erros e avisos juntos; só com avisos, o rótulo diz avisos', () => {
    expect(rotuloDosProblemas([erro('x')])).toBe('1 problema no mapa')
    expect(rotuloDosProblemas([aviso('x'), erro('y'), aviso('z')])).toBe('3 problemas no mapa')
    expect(rotuloDosProblemas([aviso('x')])).toBe('1 aviso no mapa')
    expect(rotuloDosProblemas([aviso('x'), aviso('y')])).toBe('2 avisos no mapa')
  })

  it('os erros vêm primeiro, cada grupo na ordem dele', () => {
    expect(errosPrimeiro([aviso('a1'), erro('e1'), aviso('a2'), erro('e2')]).map((p) => p.texto)).toEqual(['e1', 'e2', 'a1', 'a2'])
  })
})

describe('a chave de dispensa', () => {
  it('é a pasta (sem diferenciar maiúsculas e barras) e o commit da base', () => {
    expect(chaveDeDispensa('D:\\projetos\\Cobrancas', 'a1b2c3d')).toBe(chaveDeDispensa('d:/projetos/cobrancas/', 'a1b2c3d'))
    expect(chaveDeDispensa('D:\\projetos\\cobrancas', 'a1b2c3d')).not.toBe(chaveDeDispensa('D:\\projetos\\cobrancas', 'e4f5a6b'))
    expect(chaveDeDispensa('D:\\projetos\\cobrancas', 'a1b2c3d')).not.toBe(chaveDeDispensa('D:\\projetos\\vitrine', 'a1b2c3d'))
  })
})

describe('o texto do arquivo quebrado', () => {
  it('leva a linha e a coluna do erro do JSON, com a última versão boa ou sem ela', () => {
    expect(textoDoArquivoQuebrado('O JSON não abre (linha 42, coluna 7)', true)).toBe(
      'O arquivo tem um erro (linha 42, coluna 7): mostrando a última versão boa.',
    )
    expect(textoDoArquivoQuebrado('O JSON não abre (linha 42, coluna 7)', false)).toBe('O arquivo tem um erro (linha 42, coluna 7).')
    expect(textoDoArquivoQuebrado('O JSON não abre', true)).toBe('O arquivo tem um erro: mostrando a última versão boa.')
    expect(textoDoArquivoQuebrado('O arquivo precisa ser um objeto JSON', true)).toBe(
      'O arquivo tem um erro (o arquivo precisa ser um objeto JSON): mostrando a última versão boa.',
    )
  })
})

// A faixa, com os apps fictícios do teste dos mapas.
const vitrine: App = { id: 'f1', nome: 'Vitrine', pasta: 'D:\\projetos\\vitrine-web', variacoes: [] }
const cobrancas: App = { id: 'b1', nome: 'Cobranças', pasta: 'D:\\projetos\\cobrancas-api', variacoes: [] }

const mapa = (extra: Partial<Mapa> = {}): Mapa => ({
  versao: 1,
  zonas: [],
  componentes: [
    { id: 'web', nome: 'Web', coluna: 0, linha: 0, vivo: { servico: 'web' } },
    { id: 'banco', nome: 'Banco', coluna: 1, linha: 0 },
  ],
  ligacoes: [{ de: 'web', para: 'banco' }],
  fluxos: [],
  ...extra,
})
const lido = (m: unknown, modificado = 1000): LeituraDoMapa => ({
  estado: 'lido',
  texto: typeof m === 'string' ? m : JSON.stringify(m),
  modificado,
})
const bom = (m: Mapa = mapa()) => aplicarLeitura(CARREGANDO, lido(m))
const emDia: SituacaoDoMapa = { commit: 'a1b2c3d', data: 100, editando: false, mudaram: [] }
const velho: SituacaoDoMapa = { ...emDia, mudaram: ['docker-compose.yml', 'nginx/nginx.conf'] }

const SEM_NADA: OpcoesDaFaixa = { juntar: false, dockerFora: false, dispensados: new Set() }

/** A faixa de um app sozinho, com o desenho da última versão boa dele. */
function faixaDoApp(estado: MapaDoApp, situacao: SituacaoDoMapa | null | undefined, opcoes: Partial<OpcoesDaFaixa> = {}) {
  const desenho = desenhar(entradasDoDesenho([vitrine], { tipo: 'app', id: 'f1' }, { f1: estado }), { quadros: false })
  const apps: AppNaFaixa[] = [{ app: vitrine, pasta: vitrine.pasta, mapa: estado, situacao }]
  return avisosDaFaixa(apps, desenho, { ...SEM_NADA, ...opcoes })
}

describe('a faixa de um app sozinho', () => {
  it('some com o mapa em dia, sem git ou antes de o git responder', () => {
    expect(faixaDoApp(bom(), emDia)).toEqual([])
    expect(faixaDoApp(bom(), null)).toEqual([])
    expect(faixaDoApp(bom(), undefined)).toEqual([])
  })

  it('põe as linhas na ordem: o arquivo quebrado, os problemas, o mapa velho e o Docker', () => {
    // A última versão boa tem um passo sem caminho (um aviso do desenho); o texto novo não abre.
    const comAviso = mapa({
      componentes: [...mapa().componentes, { id: 'fila', nome: 'Fila', coluna: 2, linha: 0 }],
      fluxos: [{ id: 'f', nome: 'Pedir', passos: [{ em: 'web', texto: 'a' }, { em: 'fila', texto: 'b' }] }],
    })
    const quebrado = aplicarLeitura(bom(comAviso), lido('{ "versao": 1,', 2000))
    const linhas = faixaDoApp(quebrado, velho, { dockerFora: true })
    expect(linhas.map((l) => l.tipo)).toEqual(['leitura', 'problemas', 'velho', 'docker'])

    const [leitura, problemas, mapaVelho] = linhas
    expect(leitura).toMatchObject({ tipo: 'leitura', pasta: vitrine.pasta })
    expect(leitura?.tipo === 'leitura' && leitura.texto).toMatch(/^O arquivo tem um erro \(linha 1, coluna \d+\): mostrando a última versão boa\.$/)
    expect(leitura?.tipo === 'leitura' && leitura.corrigir).toEqual([expect.stringMatching(/^O JSON não abre \(linha 1/)])
    // O erro do JSON já está na linha de cima: nos problemas, só o aviso do desenho.
    expect(problemas).toEqual({
      tipo: 'problemas',
      chave: 'problemas:f1',
      pasta: vitrine.pasta,
      problemas: [aviso('No fluxo Pedir, não há caminho de Web até Fila')],
    })
    expect(mapaVelho).toEqual({
      tipo: 'velho',
      chave: 'velho:f1',
      pasta: vitrine.pasta,
      mudaram: velho.mudaram,
      dispensa: chaveDeDispensa(vitrine.pasta, 'a1b2c3d'),
    })
  })

  it('sem a última versão boa, quem diz é a página: o arquivo quebrado e a leitura com erro ficam fora da faixa', () => {
    expect(faixaDoApp(aplicarLeitura(CARREGANDO, lido('{', 1000)), null)).toEqual([])
    expect(faixaDoApp(falhaNaLeitura(CARREGANDO, 'O docs/arquitetura.json passa de 1 MB.'), null)).toEqual([])
    expect(faixaDoApp(aplicarLeitura(CARREGANDO, { estado: 'pastaSumiu' }), null)).toEqual([])
  })

  it('o erro do núcleo, com a última versão boa, aparece sem o Corrigir', () => {
    const grande = falhaNaLeitura(bom(), 'O docs/arquitetura.json passa de 1 MB.')
    expect(faixaDoApp(grande, emDia)).toEqual([
      {
        tipo: 'leitura',
        chave: 'leitura:f1',
        pasta: vitrine.pasta,
        texto: 'O docs/arquitetura.json passa de 1 MB: mostrando a última versão boa.',
      },
    ])
  })

  it('os problemas do arquivo, com os erros primeiro', () => {
    const comProblemas = mapa({
      componentes: [
        { id: 'web', nome: 'Web', icone: 'foguete', coluna: 0, linha: 0 },
        { id: 'banco', nome: 'Banco', coluna: 1, linha: 0 },
      ],
      ligacoes: [{ de: 'web', para: 'cache' }],
    })
    const [linha] = faixaDoApp(bom(comProblemas), emDia)
    expect(linha?.tipo === 'problemas' && linha.problemas).toEqual([
      erro('A ligação de "web" para "cache" cita "cache", que não existe; ela ficou de fora'),
      aviso('O componente "web" usa o ícone "foguete", que não está na lista; vai para a caixa'),
    ])
  })

  it('o mapa velho não aparece com o arquivo sendo editado, sem nada que mudou ou dispensado', () => {
    expect(faixaDoApp(bom(), { ...velho, editando: true })).toEqual([])
    expect(faixaDoApp(bom(), emDia)).toEqual([])
    const dispensados = new Set([chaveDeDispensa('d:/projetos/vitrine-web', 'a1b2c3d')])
    expect(faixaDoApp(bom(), velho, { dispensados })).toEqual([])
    // Outra base (o Claude conferiu o mapa): o aviso volta, se ainda valer.
    expect(faixaDoApp(bom(), { ...velho, commit: 'e4f5a6b' }, { dispensados }).map((l) => l.tipo)).toEqual(['velho'])
  })

  it('o mapa velho precisa de um mapa à vista', () => {
    expect(faixaDoApp(aplicarLeitura(CARREGANDO, { estado: 'ausente' }), velho)).toEqual([])
  })
})

describe('a faixa do subgrupo', () => {
  // A vitrine aponta para a API de cobranças, que não diz a entrada: o aviso é da Cobranças, cujo mapa precisa mudar.
  const daVitrine = mapa({
    componentes: [
      { id: 'web', nome: 'Web', coluna: 0, linha: 0 },
      { id: 'api', nome: 'API', coluna: 1, linha: 0, repositorio: 'cobrancas-api' },
    ],
    ligacoes: [{ de: 'web', para: 'api' }],
  })

  function faixaDoSubgrupo(mapas: Record<string, MapaDoApp>, situacoes: Record<string, SituacaoDoMapa | null> = {}) {
    const apps = [vitrine, cobrancas]
    const desenho = desenhar(entradasDoDesenho(apps, { tipo: 'subgrupo', id: 's1' }, mapas), { quadros: true })
    const naFaixa = apps.map((app) => ({ app, pasta: app.pasta, mapa: mapas[app.id], situacao: situacoes[app.id] }))
    return avisosDaFaixa(naFaixa, desenho, { ...SEM_NADA, juntar: true })
  }

  it('cada linha leva o nome do app e vale para a pasta dele; os problemas do desenho vão para o app que precisa mudar', () => {
    const linhas = faixaDoSubgrupo({ f1: bom(daVitrine), b1: bom() }, { b1: velho })
    expect(linhas).toEqual([
      {
        tipo: 'problemas',
        chave: 'problemas:b1',
        nome: 'Cobranças',
        pasta: cobrancas.pasta,
        problemas: [aviso('O mapa não diz a entrada: a seta de Web, de Vitrine, chega no quadro')],
      },
      {
        tipo: 'velho',
        chave: 'velho:b1',
        nome: 'Cobranças',
        pasta: cobrancas.pasta,
        mudaram: velho.mudaram,
        dispensa: chaveDeDispensa(cobrancas.pasta, 'a1b2c3d'),
      },
    ])
  })

  it('sem versão boa, o arquivo quebrado e a pasta que sumiu entram na faixa (o quadro fica vazio)', () => {
    const linhas = faixaDoSubgrupo({
      f1: aplicarLeitura(CARREGANDO, lido('[]')),
      b1: aplicarLeitura(CARREGANDO, { estado: 'pastaSumiu' }),
    })
    expect(linhas).toEqual([
      {
        tipo: 'leitura',
        chave: 'leitura:f1',
        nome: 'Vitrine',
        pasta: vitrine.pasta,
        texto: 'O arquivo tem um erro (o arquivo precisa ser um objeto JSON).',
        corrigir: ['O arquivo precisa ser um objeto JSON'],
      },
      {
        tipo: 'leitura',
        chave: 'leitura:b1',
        nome: 'Cobranças',
        pasta: cobrancas.pasta,
        texto: `A pasta ${cobrancas.pasta} não existe mais.`,
      },
    ])
  })

  it('o app sem o arquivo não tem linha: o quadro vazio já diz', () => {
    expect(faixaDoSubgrupo({ f1: bom(), b1: aplicarLeitura(CARREGANDO, { estado: 'ausente' }) })).toEqual([])
  })
})
