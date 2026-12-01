// O estado ao vivo dos componentes: as portas das execuções do app e os contêineres do docker compose.
// Não importa execucoes.ts (puxaria a loja e o window): ativa é a que não encerrou, como estaAtiva.
import { mesmaPasta } from '../texto'
import type { Conteiner, Execucao, Uso } from '../tipos'
import type { Vivo } from './formato'

export type Estado = 'rodando' | 'subindo' | 'falha' | 'parado'

export interface FontesDoVivo {
  pasta: string
  portas: number[]
  /** `null` quando o Docker não respondeu. */
  conteineres: Conteiner[] | null
}

export function estadoDoConteiner(c: Conteiner): Estado {
  if (c.estado === 'running') {
    if (c.saude === 'starting') return 'subindo'
    if (c.saude === 'unhealthy') return 'falha'
    return 'rodando'
  }
  if (c.estado === 'restarting') return 'falha'
  return 'parado'
}

/** Do melhor para o pior: rodando ganha de subindo, que ganha de com falha, que ganha de parado. */
const DO_MELHOR_AO_PIOR: Estado[] = ['rodando', 'subindo', 'falha', 'parado']

/**
 * `null` quando não há como saber (sem `vivo`, ou o Docker sem resposta). Um serviço pode ter mais de um contêiner
 * na pasta (o `--scale`, o que ficou parado de uma subida antiga): vale o melhor estado entre eles.
 */
export function estadoDoComponente(vivo: Vivo | undefined, fontes: FontesDoVivo): Estado | null {
  if (!vivo || (vivo.servico === undefined && vivo.porta === undefined)) return null
  if (vivo.porta !== undefined && fontes.portas.includes(vivo.porta)) return 'rodando'
  if (vivo.servico !== undefined) {
    if (fontes.conteineres === null) return null
    const estados = fontes.conteineres
      .filter((x) => x.servico === vivo.servico && mesmaPasta(x.pasta, fontes.pasta))
      .map(estadoDoConteiner)
    return DO_MELHOR_AO_PIOR.find((e) => estados.includes(e)) ?? 'parado'
  }
  return 'parado'
}

/** A seta acende quando alguma ponta roda e nenhuma está parada ou com falha (`null` não conta). */
export function setaAcesa(a: Estado | null, b: Estado | null): boolean {
  const pontas = [a, b]
  if (pontas.some((p) => p === 'parado' || p === 'falha')) return false
  return pontas.some((p) => p === 'rodando')
}

export function portasDoApp(
  execucoes: Execucao[],
  uso: Record<string, Uso>,
  appId: string,
  pasta: string,
): number[] {
  const portas = new Set<number>()
  for (const e of execucoes) {
    if (e.appId !== appId || e.estado === 'encerrada' || !mesmaPasta(e.pasta, pasta)) continue
    for (const p of uso[e.id]?.portas ?? []) portas.add(p)
  }
  return [...portas].sort((x, y) => x - y)
}
