import { describe, expect, it } from 'vitest'
import { todosOsApps } from './apps'
import { arrumar, comSemGrupo, gruposComNome, grupoSemGrupo, ordenar, SEM_GRUPO } from './semGrupo'
import { itensDaGrade } from './subgrupos'
import type { App, Config, Grupo } from './tipos'

const app = (id: string): App => ({ id, nome: id, pasta: `D:\\projetos\\${id}`, variacoes: [] })
const grupo = (id: string, ...apps: string[]): Grupo => ({ id, nome: id, apps: apps.map(app) })
const soltos = (...apps: string[]): Grupo => ({ id: SEM_GRUPO, nome: 'Sem grupo', apps: apps.map(app) })
const ids = (grupos: Grupo[]) => grupos.map((g) => g.id)

describe('o grupo dos apps soltos', () => {
  it('nasce vazio, na frente dos outros, para receber um app', () => {
    const grupos = comSemGrupo([grupo('trabalho', 'loja'), grupo('pessoal')])
    expect(ids(grupos)).toEqual([SEM_GRUPO, 'trabalho', 'pessoal'])
    expect(grupos[0]).toEqual({ id: SEM_GRUPO, nome: 'Sem grupo', apps: [] })
  })

  it('não nasce de novo se já existe', () => {
    const grupos = [soltos('notas'), grupo('trabalho')]
    expect(comSemGrupo(grupos)).toBe(grupos)
  })

  it('é achado pelo id, e os outros são os grupos com nome', () => {
    const grupos = [soltos('notas'), grupo('trabalho'), grupo('pessoal')]
    expect(grupoSemGrupo(grupos)?.apps.map((a) => a.id)).toEqual(['notas'])
    expect(ids(gruposComNome(grupos))).toEqual(['trabalho', 'pessoal'])
    expect(grupoSemGrupo([grupo('trabalho')])).toBeUndefined()
  })
})

describe('como o launcher.json guarda os apps soltos', () => {
  it('some o grupo dos soltos quando o último app sai dele', () => {
    expect(ids(arrumar([soltos(), grupo('trabalho', 'loja')]))).toEqual(['trabalho'])
  })

  it('fica na frente, mesmo que alguém o tenha posto no meio', () => {
    expect(ids(arrumar([grupo('trabalho'), soltos('notas'), grupo('pessoal')]))).toEqual([SEM_GRUPO, 'trabalho', 'pessoal'])
  })

  it('devolve a mesma lista quando não há o que arrumar', () => {
    const semSoltos = [grupo('trabalho'), grupo('pessoal')]
    const comSoltos = [soltos('notas'), grupo('trabalho')]
    expect(arrumar(semSoltos)).toBe(semSoltos)
    expect(arrumar(comSoltos)).toBe(comSoltos)
  })

  it('um grupo com nome pode ficar vazio', () => {
    expect(ids(arrumar([soltos('notas'), grupo('vazio')]))).toEqual([SEM_GRUPO, 'vazio'])
  })
})

describe('a ordem dos grupos depois de arrastar um', () => {
  it('reordena os grupos com nome e deixa os soltos na frente', () => {
    const grupos = [soltos('notas'), grupo('trabalho'), grupo('pessoal'), grupo('estudos')]
    expect(ids(ordenar(grupos, ['estudos', 'trabalho', 'pessoal']))).toEqual([SEM_GRUPO, 'estudos', 'trabalho', 'pessoal'])
  })

  it('ignora o id que não existe e o dos soltos', () => {
    const grupos = [soltos('notas'), grupo('trabalho'), grupo('pessoal')]
    expect(ids(ordenar(grupos, ['pessoal', SEM_GRUPO, 'sumiu', 'trabalho']))).toEqual([SEM_GRUPO, 'pessoal', 'trabalho'])
  })

  it('sem apps soltos, é só a ordem pedida', () => {
    expect(ids(ordenar([grupo('trabalho'), grupo('pessoal')], ['pessoal', 'trabalho']))).toEqual(['pessoal', 'trabalho'])
  })
})

describe('os apps soltos valem como os de um grupo', () => {
  const config: Config = {
    versao: 1,
    tema: 'escuro',
    grupos: [{ ...soltos('notas', 'api', 'front'), subgrupos: [{ id: 's', nome: 'sistema', apps: ['api', 'front'] }] }, grupo('trabalho', 'loja')],
  }

  it('entram na lista de todos os apps, que o vl e a busca usam', () => {
    expect(todosOsApps(config).map(({ app: a, grupo: g }) => `${a.id} (${g.nome})`)).toEqual([
      'notas (Sem grupo)',
      'api (Sem grupo)',
      'front (Sem grupo)',
      'loja (trabalho)',
    ])
  })

  it('juntam-se num subgrupo, que entra na grade no lugar do primeiro app', () => {
    const grade = itensDaGrade(config.grupos[0]!).map((i) => (i.tipo === 'app' ? i.app.id : `${i.subgrupo.nome}(${i.apps.map((a) => a.id).join('+')})`))
    expect(grade).toEqual(['notas', 'sistema(api+front)'])
  })
})
