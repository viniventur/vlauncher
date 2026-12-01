// O `vl arquitetura` (src/lib/canal.ts): de que pasta cada app do mapa vem quando o `vl` foi chamado de uma
// worktree, e o texto da resposta. Fica aqui o que dá para testar sem a loja.

import { pastaDoApp, pastaNaWorktree } from '../apps'
import { mesmaPasta } from '../texto'
import type { App, OndeEsta } from '../tipos'

/**
 * A pasta e o local (a branch, ou o commit) dos apps que estão na worktree de onde o `vl` foi chamado, quando
 * ela não é a escolhida em "Onde rodar". Sem nenhum, `undefined`: o canvas usa a pasta escolhida de cada app.
 */
export function pastasDaWorktree(apps: App[], onde: OndeEsta | null): Record<string, { pasta: string; local: string }> | undefined {
  const pastas: Record<string, { pasta: string; local: string }> = {}
  for (const app of apps) {
    const pasta = onde && pastaNaWorktree(app, onde)
    if (!onde || !pasta || mesmaPasta(pasta, pastaDoApp(app))) continue
    pastas[app.id] = { pasta, local: onde.branch ?? `HEAD ${onde.head}` }
  }
  return Object.keys(pastas).length > 0 ? pastas : undefined
}

/** O que o `vl arquitetura` responde ao abrir o canvas, com a worktree de onde veio, se for o caso. */
export function textoAoAbrir(
  tipo: 'app' | 'subgrupo',
  nome: string,
  apps: App[],
  pastas?: Record<string, { pasta: string; local: string }>,
): string {
  const locais = apps.flatMap((a) => {
    const local = pastas?.[a.id]?.local
    return local ? [{ nome: a.nome, local }] : []
  })
  if (tipo === 'app') return `Abri o mapa da arquitetura de ${nome}${locais[0] ? ` (${locais[0].local})` : ''}.`
  const doLocal = locais.map((l) => `${l.nome} em ${l.local}`)
  return `Abri o mapa da arquitetura do subgrupo ${nome}${doLocal.length > 0 ? ` (${doLocal.join(', ')})` : ''}.`
}
