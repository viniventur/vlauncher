import { describe, expect, it } from 'vitest'
import type { App, OndeEsta } from '../tipos'
import { pastasDaWorktree, textoAoAbrir } from './abrir'

const app = (id: string, nome: string, pasta: string, extra: Partial<App> = {}): App => ({ id, nome, pasta, variacoes: [], ...extra })

// O subgrupo fictício: a loja-front e a loja-api, cada uma no seu repositório.
const FRONT = app('a1', 'loja-front', 'D:\\projetos\\loja-front')
const API = app('a2', 'loja-api', 'D:\\projetos\\loja-api')
const WT = 'D:\\projetos\\loja-api\\.claude\\worktrees\\feat-x'
const naWorktree: OndeEsta = { raizPrincipal: 'D:\\projetos\\loja-api', raiz: WT, branch: 'feat/x', head: 'abc1234' }

describe('pastasDaWorktree', () => {
  it('a worktree de onde o vl foi chamado entra, com a branch', () => {
    expect(pastasDaWorktree([API], naWorktree)).toEqual({ a2: { pasta: WT, local: 'feat/x' } })
  })

  it('a pasta igual à escolhida em Onde rodar não entra', () => {
    expect(pastasDaWorktree([{ ...API, pastaAtual: WT, localAtual: 'feat/x' }], naWorktree)).toBeUndefined()
    // A mesma pasta, escrita de outro jeito.
    const outroJeito = { ...API, pastaAtual: 'd:/projetos/loja-api/.claude/worktrees/feat-x/' }
    expect(pastasDaWorktree([outroJeito], naWorktree)).toBeUndefined()
    // Da pasta principal, com a principal escolhida.
    expect(pastasDaWorktree([API], { ...naWorktree, raiz: 'D:\\projetos\\loja-api', branch: 'main' })).toBeUndefined()
  })

  it('um app de outro repositório não entra', () => {
    expect(pastasDaWorktree([FRONT], naWorktree)).toBeUndefined()
    expect(pastasDaWorktree([API, FRONT], naWorktree)).toEqual({ a2: { pasta: WT, local: 'feat/x' } })
  })

  it('fora de um repositório, nenhuma', () => {
    expect(pastasDaWorktree([API, FRONT], null)).toBeUndefined()
  })

  it('sem branch, o commit; da principal com uma worktree escolhida, a principal; num monorepo, a subpasta', () => {
    expect(pastasDaWorktree([API], { ...naWorktree, branch: null })).toEqual({ a2: { pasta: WT, local: 'HEAD abc1234' } })
    const principal = { ...naWorktree, raiz: 'D:\\projetos\\loja-api', branch: 'main' }
    expect(pastasDaWorktree([{ ...API, pastaAtual: WT }], principal)).toEqual({ a2: { pasta: 'D:\\projetos\\loja-api', local: 'main' } })
    const web = app('m1', 'web', 'D:\\projetos\\mono\\web')
    const doMono = { raizPrincipal: 'D:\\projetos\\mono', raiz: 'D:\\projetos\\mono\\.claude\\worktrees\\x', branch: 'x', head: 'f00' }
    expect(pastasDaWorktree([web], doMono)).toEqual({ m1: { pasta: 'D:\\projetos\\mono\\.claude\\worktrees\\x\\web', local: 'x' } })
  })
})

describe('textoAoAbrir', () => {
  it('sem worktree, só o nome', () => {
    expect(textoAoAbrir('app', 'loja-api', [API])).toBe('Abri o mapa da arquitetura de loja-api.')
    expect(textoAoAbrir('subgrupo', 'loja', [API, FRONT])).toBe('Abri o mapa da arquitetura do subgrupo loja.')
  })

  it('de uma worktree, diz a branch; no subgrupo, com os apps que vêm dela', () => {
    const pastas = { a2: { pasta: WT, local: 'feat/x' } }
    expect(textoAoAbrir('app', 'loja-api', [API], pastas)).toBe('Abri o mapa da arquitetura de loja-api (feat/x).')
    expect(textoAoAbrir('subgrupo', 'loja', [API, FRONT], pastas)).toBe('Abri o mapa da arquitetura do subgrupo loja (loja-api em feat/x).')
  })
})
