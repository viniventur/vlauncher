// Os apps sem grupo: ficam soltos no alto da galeria, sem cabeçalho. No launcher.json, moram num grupo
// de id fixo, o primeiro da lista, que só existe enquanto tem app. Assim, tudo o que vale para os apps
// de um grupo (arrastar, juntar num subgrupo, a busca, o `vl`) vale para eles, sem outro caminho.

import type { Grupo } from './tipos'

/** O id do grupo dos apps soltos. É também o valor de "Sem grupo" onde se escolhe o grupo de um app. */
export const SEM_GRUPO = 'sem-grupo'
/** O nome que vai para o arquivo, e que a busca e o `vl apps` mostram no lugar do nome do grupo. */
export const NOME_SEM_GRUPO = 'Sem grupo'

export const ehSemGrupo = (grupo: Pick<Grupo, 'id'>) => grupo.id === SEM_GRUPO

/** O grupo dos apps soltos, se houver algum app solto. */
export const grupoSemGrupo = (grupos: Grupo[]) => grupos.find(ehSemGrupo)

/** Os grupos de verdade: os que têm cabeçalho na galeria, e que dá para reordenar, recolher e remover. */
export const gruposComNome = (grupos: Grupo[]) => grupos.filter((g) => !ehSemGrupo(g))

/** Os grupos com o dos apps soltos, que nasce vazio e na frente se faltar: para receber um app. */
export function comSemGrupo(grupos: Grupo[]): Grupo[] {
  return grupos.some(ehSemGrupo) ? grupos : [{ id: SEM_GRUPO, nome: NOME_SEM_GRUPO, apps: [] }, ...grupos]
}

/**
 * Os grupos como o launcher.json os guarda: o dos apps soltos na frente, e só enquanto tem app. Devolve
 * a mesma lista quando ela já está assim.
 */
export function arrumar(grupos: Grupo[]): Grupo[] {
  const i = grupos.findIndex(ehSemGrupo)
  if (i < 0) return grupos
  const soltos = grupos[i]!
  if (soltos.apps.length === 0) return gruposComNome(grupos)
  return i === 0 ? grupos : [soltos, ...gruposComNome(grupos)]
}

/** Depois de arrastar um grupo: os grupos com nome na ordem dos ids, e o dos apps soltos na frente. */
export function ordenar(grupos: Grupo[], ids: string[]): Grupo[] {
  const comNome = new Map(gruposComNome(grupos).map((g) => [g.id, g]))
  return [...grupos.filter(ehSemGrupo), ...ids.map((id) => comNome.get(id)).filter((g): g is Grupo => Boolean(g))]
}
