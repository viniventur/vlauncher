import { describe, expect, it } from 'vitest'
import type { Conteiner, Execucao, Uso } from '../tipos'
import {
  estadoDoComponente,
  estadoDoConteiner,
  portasDoApp,
  setaAcesa,
  type FontesDoVivo,
} from './vivo'

const conteiner = (estado: string, saude: string | null = null, servico = 'api'): Conteiner => ({
  pasta: 'C:/Projetos/loja',
  servico,
  estado,
  saude,
})

const fontes = (p: Partial<FontesDoVivo> = {}): FontesDoVivo => ({
  pasta: 'C:\\projetos\\LOJA',
  portas: [],
  conteineres: [],
  ...p,
})

describe('estadoDoConteiner', () => {
  it('running sem saúde ou saudável roda', () => {
    expect(estadoDoConteiner(conteiner('running'))).toBe('rodando')
    expect(estadoDoConteiner(conteiner('running', 'healthy'))).toBe('rodando')
  })
  it('running starting sobe, unhealthy falha', () => {
    expect(estadoDoConteiner(conteiner('running', 'starting'))).toBe('subindo')
    expect(estadoDoConteiner(conteiner('running', 'unhealthy'))).toBe('falha')
  })
  it('restarting falha e o resto para', () => {
    expect(estadoDoConteiner(conteiner('restarting'))).toBe('falha')
    expect(estadoDoConteiner(conteiner('exited'))).toBe('parado')
    expect(estadoDoConteiner(conteiner('created'))).toBe('parado')
  })
})

describe('estadoDoComponente', () => {
  it('sem vivo ou vazio é null', () => {
    expect(estadoDoComponente(undefined, fontes())).toBeNull()
    expect(estadoDoComponente({}, fontes())).toBeNull()
  })
  it('a porta rodando ganha sempre', () => {
    expect(estadoDoComponente({ porta: 3000 }, fontes({ portas: [3000] }))).toBe('rodando')
    expect(
      estadoDoComponente({ servico: 'api', porta: 3000 }, fontes({ portas: [3000], conteineres: null })),
    ).toBe('rodando')
  })
  it('só com porta, fora das portas, é parado', () => {
    expect(estadoDoComponente({ porta: 3000 }, fontes({ portas: [4000] }))).toBe('parado')
  })
  it('com serviço, vale o contêiner da mesma pasta', () => {
    const f = fontes({ conteineres: [conteiner('running', 'starting')] })
    expect(estadoDoComponente({ servico: 'api' }, f)).toBe('subindo')
  })
  it('dois contêineres do mesmo serviço na pasta: vale o melhor, em qualquer ordem', () => {
    const parado = conteiner('exited')
    const rodando = conteiner('running', 'healthy')
    expect(estadoDoComponente({ servico: 'api' }, fontes({ conteineres: [parado, rodando] }))).toBe('rodando')
    expect(estadoDoComponente({ servico: 'api' }, fontes({ conteineres: [rodando, parado] }))).toBe('rodando')
    const subindo = conteiner('running', 'starting')
    const falha = conteiner('restarting')
    expect(estadoDoComponente({ servico: 'api' }, fontes({ conteineres: [falha, parado, subindo] }))).toBe('subindo')
    expect(estadoDoComponente({ servico: 'api' }, fontes({ conteineres: [parado, falha] }))).toBe('falha')
    // O melhor de outra pasta não conta.
    const deOutraPasta = { ...rodando, pasta: 'C:/outra' }
    expect(estadoDoComponente({ servico: 'api' }, fontes({ conteineres: [deOutraPasta, parado] }))).toBe('parado')
  })
  it('serviço sem contêiner é parado', () => {
    const f = fontes({ conteineres: [conteiner('running', null, 'outro')] })
    expect(estadoDoComponente({ servico: 'api' }, f)).toBe('parado')
  })
  it('ignora contêiner de outra pasta', () => {
    const f = fontes({ conteineres: [{ ...conteiner('running'), pasta: 'C:/outra' }] })
    expect(estadoDoComponente({ servico: 'api' }, f)).toBe('parado')
  })
  describe('o compose numa subpasta (docker compose -f infra/compose.yml)', () => {
    const daSubpasta = (pasta: string) => ({ ...conteiner('running'), pasta })

    it('conta, depois que as pastas alheias chegaram', () => {
      const f = fontes({ alheias: [], conteineres: [daSubpasta('C:/Projetos/loja/infra')] })
      expect(estadoDoComponente({ servico: 'api' }, f)).toBe('rodando')
    })
    it('antes delas, só vale a pasta do app', () => {
      const f = fontes({ conteineres: [daSubpasta('C:/Projetos/loja/infra')] })
      expect(estadoDoComponente({ servico: 'api' }, f)).toBe('parado')
    })
    it('não conta o de uma pasta alheia dentro da do app (outra worktree, outro app)', () => {
      const worktree = 'C:/Projetos/loja/.claude/worktrees/nova'
      const f = fontes({ alheias: [worktree], conteineres: [daSubpasta(`${worktree}/infra`)] })
      expect(estadoDoComponente({ servico: 'api' }, f)).toBe('parado')
      const naPropria = fontes({ alheias: [worktree], conteineres: [daSubpasta(worktree)] })
      expect(estadoDoComponente({ servico: 'api' }, naPropria)).toBe('parado')
    })
    it('a alheia que é a própria pasta, ou que a contém, não tira nada', () => {
      const f = fontes({ alheias: ['C:/Projetos/loja', 'C:/Projetos'], conteineres: [daSubpasta('C:/Projetos/loja/infra')] })
      expect(estadoDoComponente({ servico: 'api' }, f)).toBe('rodando')
    })
    it('a pasta vizinha de nome parecido não é subpasta', () => {
      const f = fontes({ alheias: [], conteineres: [daSubpasta('C:/Projetos/loja-admin')] })
      expect(estadoDoComponente({ servico: 'api' }, f)).toBe('parado')
    })
  })
  it('Docker sem resposta dá null, mesmo com a porta fora', () => {
    expect(estadoDoComponente({ servico: 'api' }, fontes({ conteineres: null }))).toBeNull()
    expect(
      estadoDoComponente({ servico: 'api', porta: 3000 }, fontes({ conteineres: null, portas: [1] })),
    ).toBeNull()
  })
})

describe('setaAcesa', () => {
  it('acende com uma ponta rodando e nenhuma parada ou em falha', () => {
    expect(setaAcesa('rodando', 'rodando')).toBe(true)
    expect(setaAcesa('rodando', null)).toBe(true)
    expect(setaAcesa(null, 'rodando')).toBe(true)
    expect(setaAcesa('rodando', 'subindo')).toBe(true)
  })
  it('apaga com parada, falha ou sem nenhuma rodando', () => {
    expect(setaAcesa('rodando', 'parado')).toBe(false)
    expect(setaAcesa('falha', 'rodando')).toBe(false)
    expect(setaAcesa(null, null)).toBe(false)
    expect(setaAcesa('subindo', 'subindo')).toBe(false)
  })
})

describe('portasDoApp', () => {
  const exec = (id: string, appId: string, pasta: string, estado: string): Execucao =>
    ({ id, appId, pasta, estado }) as Execucao
  const uso = (id: string, portas: number[]): Uso => ({ id, portas }) as Uso
  const execucoes = [
    exec('1', 'a', 'C:\\Projetos\\Loja', 'rodando'),
    exec('2', 'a', 'c:/projetos/loja', 'parando'),
    exec('3', 'a', 'C:/projetos/loja', 'encerrada'),
    exec('4', 'a', 'C:/projetos/outra', 'rodando'),
    exec('5', 'b', 'C:/projetos/loja', 'rodando'),
  ]
  const usos = {
    '1': uso('1', [5173, 3000]),
    '2': uso('2', [3000, 80]),
    '3': uso('3', [9]),
    '4': uso('4', [7]),
  }

  it('junta as portas das ativas do app na pasta, sem repetir, em ordem', () => {
    expect(portasDoApp(execucoes, usos, 'a', 'C:/PROJETOS/loja')).toEqual([80, 3000, 5173])
  })
  it('sem uso medido ou sem execução, nada', () => {
    expect(portasDoApp(execucoes, {}, 'a', 'C:/projetos/loja')).toEqual([])
    expect(portasDoApp([], usos, 'a', 'C:/projetos/loja')).toEqual([])
  })
})
