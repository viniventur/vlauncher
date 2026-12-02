import { Box, Server } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { lerMapa, posicaoPelaMensagem } from './conferir'
import { temErro } from './formato'
import { ICONES, iconeDe } from './icones'

// Um mapa fictício pequeno: navegador, api e banco, uma zona, duas ligações e um fluxo.
const bom = {
  versao: 1,
  nome: 'Loja de exemplo',
  resumo: 'Uma loja fictícia',
  entrada: 'navegador',
  zonas: [{ id: 'nuvem', nome: 'Na nuvem', icone: 'cloud' }],
  componentes: [
    { id: 'navegador', nome: 'Navegador', papel: 'o app', icone: 'laptop', coluna: 0, linha: 0 },
    {
      id: 'api',
      nome: 'API',
      zona: 'nuvem',
      icone: 'server',
      tecnologias: ['Node'],
      vivo: { servico: 'api', porta: 3000 },
    },
    { id: 'banco', nome: 'Banco', zona: 'nuvem', icone: 'database' },
  ],
  ligacoes: [
    { de: 'navegador', para: 'api', rotulo: 'HTTPS' },
    { de: 'api', para: 'banco', tracejada: true },
  ],
  fluxos: [
    {
      id: 'pedido',
      nome: 'Pedido',
      passos: [
        { em: 'navegador', texto: 'Pede' },
        { em: 'api', texto: 'Grava', segue: 'banco' },
      ],
    },
  ],
}

// Copia o mapa bom, estraga o que o teste quer e passa pelo conferir.
const com = (mudanca: (m: any) => void) => {
  const m = structuredClone(bom)
  mudanca(m)
  return lerMapa(JSON.stringify(m))
}
const textos = (c: ReturnType<typeof lerMapa>, tipo: 'erro' | 'aviso') =>
  c.problemas.filter((p) => p.tipo === tipo).map((p) => p.texto)

describe('lerMapa', () => {
  it('o mapa bom sai igual e sem problemas', () => {
    const c = lerMapa(JSON.stringify(bom))
    expect(c.problemas).toEqual([])
    expect(c.mapa).toEqual(bom)
  })

  it('JSON quebrado dá a linha e a coluna', () => {
    // a vírgula sobrando no fim: o motor aponta a linha 3, coluna 1 (o "}")
    const c = lerMapa('{\n  "versao": 1,\n}')
    expect(c.mapa).toBeNull()
    expect(c.problemas).toHaveLength(1)
    expect(c.problemas[0]?.tipo).toBe('erro')
    expect(c.problemas[0]?.texto).toMatch(/^O JSON não abre \(linha 3, coluna 1\)$/)
  })

  it('posicaoPelaMensagem: line/column, position e nenhuma', () => {
    expect(posicaoPelaMensagem('x', 'Unexpected token (line 3 column 9)')).toEqual({ linha: 3, coluna: 9 })
    // "ab\ncd\nef": a posição 4 é o "d" (linha 2, coluna 2)
    expect(posicaoPelaMensagem('ab\ncd\nef', 'Unexpected token at position 4')).toEqual({ linha: 2, coluna: 2 })
    expect(posicaoPelaMensagem('ab', 'Unexpected token at position 0')).toEqual({ linha: 1, coluna: 1 })
    expect(posicaoPelaMensagem('ab', 'Unexpected end of JSON input')).toBeNull()
  })

  it('texto vazio: o erro vai, com ou sem posição', () => {
    const c = lerMapa('')
    expect(c.mapa).toBeNull()
    expect(c.problemas[0]?.texto).toMatch(/^O JSON não abre/)
  })

  it('o que não é objeto', () => {
    for (const t of ['[]', '3', 'null', '"a"']) {
      const c = lerMapa(t)
      expect(c.mapa).toBeNull()
      expect(textos(c, 'erro')).toEqual(['O arquivo precisa ser um objeto JSON'])
    }
  })

  it('versão ausente ou não numérica: erro e o mapa segue como 1', () => {
    for (const v of [undefined, 'um']) {
      const c = com((m) => (m.versao = v))
      expect(textos(c, 'erro')).toHaveLength(1)
      expect(c.mapa?.versao).toBe(1)
      expect(c.mapa?.componentes).toHaveLength(3)
    }
  })

  it('versão zero, negativa ou fracionária: erro e o mapa segue como 1', () => {
    for (const v of [0, -1, 1.5]) {
      const c = com((m) => (m.versao = v))
      expect(textos(c, 'erro')).toEqual([`A versão do mapa é um número inteiro a partir de 1, e veio ${v}`])
      expect(c.mapa?.versao).toBe(1)
      expect(c.mapa?.componentes).toHaveLength(3)
    }
  })

  it('versão mais nova: erro e ainda devolve o mapa', () => {
    const c = com((m) => (m.versao = 2))
    expect(textos(c, 'erro')).toEqual(['Este mapa é de um vlauncher mais novo (versão 2)'])
    expect(c.mapa?.componentes).toHaveLength(3)
  })

  it('sem a lista de componentes, ou com outra coisa no lugar: erro', () => {
    // As ligações e os passos, sem os componentes, têm o erro deles depois.
    const sem = com((m) => delete m.componentes)
    expect(textos(sem, 'erro')[0]).toBe('Falta o campo "componentes", a lista dos componentes')
    expect(sem.mapa?.componentes).toEqual([])
    expect(lerMapa('{ "versao": 1 }').problemas).toEqual([{ tipo: 'erro', texto: 'Falta o campo "componentes", a lista dos componentes' }])
    for (const outra of [{ api: { nome: 'API' } }, 'api', null]) {
      const c = com((m) => (m.componentes = outra))
      expect(textos(c, 'erro')[0]).toBe('O campo "componentes" não é uma lista')
      expect(c.mapa?.componentes).toEqual([])
      expect(temErro(c.problemas)).toBe(true)
    }
  })

  it('as outras listas com outra coisa no lugar: aviso, e ficam vazias', () => {
    const c = com((m) => {
      m.zonas = { nuvem: { nome: 'Na nuvem' } }
      m.ligacoes = 'navegador -> api'
      m.componentes[1].zona = undefined
      m.componentes[2].zona = undefined
    })
    expect(c.mapa?.zonas).toEqual([])
    expect(c.mapa?.ligacoes).toEqual([])
    expect(textos(c, 'aviso')).toEqual(['O campo "zonas" não é uma lista; ele foi ignorado', 'O campo "ligacoes" não é uma lista; ele foi ignorado'])

    const f = com((m) => (m.fluxos = { pedido: m.fluxos[0] }))
    expect(f.mapa?.fluxos).toEqual([])
    expect(textos(f, 'aviso')).toEqual(['O campo "fluxos" não é uma lista; ele foi ignorado'])
  })

  it('os passos, as tecnologias e as pastas com outra coisa no lugar: aviso', () => {
    const c = com((m) => {
      m.fluxos[0].passos = { em: 'api', texto: 'x' }
      m.componentes[1].tecnologias = 'Node'
      m.componentes[1].pastas = { api: 'src' }
    })
    expect(c.mapa?.fluxos).toEqual([])
    expect(c.mapa?.componentes[1]?.tecnologias).toBeUndefined()
    expect(c.mapa?.componentes[1]?.pastas).toBeUndefined()
    expect(textos(c, 'aviso')).toEqual([
      'O campo "tecnologias" do componente "api" não é uma lista; ele foi ignorado',
      'O campo "pastas" do componente "api" não é uma lista; ele foi ignorado',
      'O campo "passos" do fluxo "pedido" não é uma lista; o fluxo ficou de fora',
    ])
    expect(textos(c, 'erro')).toEqual([])
  })

  it('textos opcionais só entram se forem texto, e listas só com itens de texto', () => {
    const c = com((m) => {
      m.nome = 4
      m.resumo = {}
      m.componentes[0].papel = 1
      m.componentes[1].tecnologias = ['Node', 3, 'TS']
      m.componentes[1].pastas = [null, 'api']
      m.ligacoes[0].rotulo = false
    })
    expect(c.mapa?.nome).toBeUndefined()
    expect(c.mapa?.resumo).toBeUndefined()
    expect(c.mapa?.componentes[0]?.papel).toBeUndefined()
    expect(c.mapa?.componentes[1]?.tecnologias).toEqual(['Node', 'TS'])
    expect(c.mapa?.componentes[1]?.pastas).toEqual(['api'])
    expect(c.mapa?.ligacoes[0]?.rotulo).toBeUndefined()
  })

  it('zonas: sem id ou nome ficam de fora; repetida vale a primeira; só avisos', () => {
    const c = com((m) => {
      m.zonas.push({ nome: 'sem id' }, { id: 'x' }, { id: 'nuvem', nome: 'Outra' })
    })
    expect(c.mapa?.zonas).toEqual(bom.zonas)
    expect(textos(c, 'aviso')).toHaveLength(3)
    expect(textos(c, 'erro')).toEqual([])
  })

  it('componentes: sem id ou nome, erro e fora; repetido vale o primeiro', () => {
    const c = com((m) => {
      m.componentes.push({ nome: 'sem id' }, { id: 'sem-nome' }, { id: 'api', nome: 'Outra API' })
    })
    expect(c.mapa?.componentes.map((x) => x.id)).toEqual(['navegador', 'api', 'banco'])
    expect(c.mapa?.componentes[1]?.nome).toBe('API')
    expect(textos(c, 'erro')).toHaveLength(3)
    expect(textos(c, 'erro').some((t) => t.includes('"api"'))).toBe(true)
  })

  it('coluna e linha que não são inteiros >= 0 são ignoradas, com aviso', () => {
    const c = com((m) => {
      m.componentes[0].coluna = -1
      m.componentes[0].linha = 1.5
      m.componentes[1].coluna = 2
      m.componentes[1].linha = 0
    })
    const [nav, api] = c.mapa!.componentes
    expect(nav?.coluna).toBeUndefined()
    expect(nav?.linha).toBeUndefined()
    expect(api?.coluna).toBe(2)
    expect(api?.linha).toBe(0)
    expect(textos(c, 'aviso')).toHaveLength(2)
  })

  it('só a coluna ou só a linha: aviso, e ele vai para a célula livre', () => {
    const c = com((m) => {
      m.componentes[1].coluna = 2
      m.componentes[2].linha = 1
    })
    expect(textos(c, 'aviso')).toEqual([
      'O componente "api" tem a coluna sem a linha; ele foi posto como um cartão sem as duas',
      'O componente "banco" tem a linha sem a coluna; ele foi posto como um cartão sem as duas',
    ])
    // A coluna inválida sozinha tem só o aviso dela.
    const invalida = com((m) => (m.componentes[1].coluna = -1))
    expect(textos(invalida, 'aviso')).toEqual(['O componente "api" tem coluna inválida; ela foi ignorada'])
  })

  it('zona que não existe: aviso e o componente fica solto', () => {
    const c = com((m) => (m.componentes[1].zona = 'fantasma'))
    expect(c.mapa?.componentes[1]?.zona).toBeUndefined()
    expect(textos(c, 'aviso')).toHaveLength(1)
    expect(textos(c, 'aviso')[0]).toContain('"fantasma"')
  })

  it('ícone fora da lista: aviso e o valor fica', () => {
    const c = com((m) => (m.componentes[1].icone = 'foguete'))
    expect(c.mapa?.componentes[1]?.icone).toBe('foguete')
    expect(textos(c, 'aviso')).toHaveLength(1)
    expect(textos(c, 'erro')).toEqual([])
  })

  it('ícone da zona fora da lista: aviso, como no componente', () => {
    const c = com((m) => (m.zonas[0].icone = 'nuvem'))
    expect(c.mapa?.zonas[0]?.icone).toBe('nuvem')
    expect(textos(c, 'aviso')).toEqual(['A zona "nuvem" usa o ícone "nuvem", que não está na lista; vai para a caixa'])
    expect(textos(c, 'erro')).toEqual([])
  })

  it('vivo: só serviço e porta válidos; vazio some', () => {
    const c = com((m) => {
      m.componentes[0].vivo = { servico: 'web', porta: 70000, extra: 1 }
      m.componentes[1].vivo = { porta: 1.5 }
      m.componentes[2].vivo = { servico: 'db', porta: 65535 }
    })
    const [nav, api, banco] = c.mapa!.componentes
    expect(nav?.vivo).toEqual({ servico: 'web' })
    expect(api?.vivo).toBeUndefined()
    expect(banco?.vivo).toEqual({ servico: 'db', porta: 65535 })
    expect(textos(c, 'aviso')).toEqual([
      'O componente "navegador" tem a porta do vivo inválida (um número de 1 a 65535, sem aspas); ela foi ignorada',
      'O componente "api" tem a porta do vivo inválida (um número de 1 a 65535, sem aspas); ela foi ignorada',
    ])
  })

  it('a porta do vivo em texto, zero ou negativa: aviso', () => {
    for (const porta of ['3333', 0, -80, null]) {
      const c = com((m) => (m.componentes[1].vivo = { servico: 'api', porta }))
      expect(c.mapa?.componentes[1]?.vivo).toEqual({ servico: 'api' })
      expect(textos(c, 'aviso'), String(porta)).toHaveLength(1)
    }
    expect(com((m) => (m.componentes[1].vivo = { porta: 1 })).problemas).toEqual([])
  })

  it('pasta fora da pasta do app: aviso, e ela fica (a gaveta não a abre)', () => {
    const c = com((m) => {
      m.componentes[1].pastas = ['api/src', './nginx.conf', '../outro-app', 'C:\\Windows', '/etc', 'src\\..\\..']
    })
    expect(c.mapa?.componentes[1]?.pastas).toHaveLength(6)
    expect(textos(c, 'aviso')).toEqual([
      'O componente "api" tem a pasta "../outro-app", fora da pasta do app; ela não abre no VS Code',
      'O componente "api" tem a pasta "C:\\Windows", fora da pasta do app; ela não abre no VS Code',
      'O componente "api" tem a pasta "/etc", fora da pasta do app; ela não abre no VS Code',
      'O componente "api" tem a pasta "src\\..\\..", fora da pasta do app; ela não abre no VS Code',
    ])
    expect(textos(c, 'erro')).toEqual([])
  })

  it('repositório só texto', () => {
    const c = com((m) => {
      m.componentes[0].repositorio = 'https://exemplo.dev/r'
      m.componentes[1].repositorio = 3
    })
    expect(c.mapa?.componentes[0]?.repositorio).toBe('https://exemplo.dev/r')
    expect(c.mapa?.componentes[1]?.repositorio).toBeUndefined()
  })

  it('ligações: inexistentes dão erro, para si mesmo dá aviso, todas ficam de fora', () => {
    const c = com((m) => {
      m.ligacoes.push({ de: 'api', para: 'nada' }, { de: 'nada', para: 'api' }, { de: 'api', para: 'api' })
      m.ligacoes[0].tracejada = 'sim'
    })
    expect(c.mapa?.ligacoes).toHaveLength(2)
    expect(c.mapa?.ligacoes[0]?.tracejada).toBeUndefined()
    expect(c.mapa?.ligacoes[1]?.tracejada).toBe(true)
    expect(textos(c, 'erro')).toHaveLength(2)
    expect(textos(c, 'aviso')).toHaveLength(1)
  })

  it('rótulo com mais de 24 caracteres: aviso, e ele fica inteiro', () => {
    const longo = 'grava a tábua de marés do ano'
    const c = com((m) => {
      m.ligacoes[0].rotulo = longo
      // 24 letras, com o acento contando uma: ainda cabe.
      m.ligacoes[1].rotulo = 'só a réplica, só leitura'
    })
    expect(c.mapa?.ligacoes[0]?.rotulo).toBe(longo)
    expect(textos(c, 'aviso')).toEqual([
      'O rótulo "grava a tábua de marés do ano" da ligação de "navegador" para "api" é longo: até 24 caracteres cabem no vão entre as colunas',
    ])
    expect(textos(c, 'erro')).toEqual([])
  })

  it('fluxos: sem id ou nome, repetido e sem passo que valha', () => {
    const c = com((m) => {
      m.fluxos.push(
        { nome: 'sem id', passos: [{ em: 'api', texto: 'x' }] },
        { id: 'sem-nome', passos: [{ em: 'api', texto: 'x' }] },
        { id: 'pedido', nome: 'Repetido', passos: [{ em: 'api', texto: 'x' }] },
        { id: 'vazio', nome: 'Vazio', passos: [{ em: 'nada', texto: 'x' }] },
      )
    })
    expect(c.mapa?.fluxos.map((f) => f.id)).toEqual(['pedido'])
    expect(textos(c, 'aviso')).toHaveLength(4)
    expect(textos(c, 'erro')).toHaveLength(1) // o passo do fluxo "vazio"
  })

  it('passos: em inexistente é erro; sem texto vira vazio; segue só texto', () => {
    const c = com((m) => {
      m.fluxos[0].passos = [{ em: 'navegador' }, { em: 'fantasma', texto: 'x' }, { em: 'api', texto: 'y', segue: 7 }]
    })
    expect(c.mapa?.fluxos[0]?.passos).toEqual([
      { em: 'navegador', texto: '' },
      { em: 'api', texto: 'y' },
    ])
    expect(textos(c, 'erro')).toHaveLength(1)
    expect(temErro(c.problemas)).toBe(true)
  })

  it('entrada que não existe: aviso e some', () => {
    const c = com((m) => (m.entrada = 'fantasma'))
    expect(c.mapa?.entrada).toBeUndefined()
    expect(textos(c, 'aviso')).toHaveLength(1)
  })
})

describe('ícones', () => {
  it('são 46 e o desconhecido cai na caixa', () => {
    expect(Object.keys(ICONES)).toHaveLength(46)
    expect(iconeDe('server')).toBe(Server)
    expect(iconeDe('nao-existe')).toBe(Box)
    expect(iconeDe()).toBe(Box)
  })
})
