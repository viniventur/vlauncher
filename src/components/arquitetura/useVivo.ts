// O estado ao vivo dos cartões. As portas vêm das execuções de cada app na pasta usada (o monitor mede de 2 em 2 s).
// Os contêineres do docker compose, só quando algum cartão diz o `servico`: uma pergunta ao Docker ao abrir e outra 3 s
// depois que a anterior voltar (o núcleo também desiste em 3 s), que serve a todos os apps; para quando o canvas fecha.

import { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api'
import type { Desenho } from '../../lib/arquitetura/desenho'
import { portasDoApp, type FontesDoVivo } from '../../lib/arquitetura/vivo'
import { useExecucoes } from '../../lib/execucoes'
import { useMonitor } from '../../lib/monitor'
import type { Conteiner } from '../../lib/tipos'
import { estadosDosCartoes, setasAcesas, temServico, type Estados } from './cartoes'

const INTERVALO_MS = 3000

export interface Vivo {
  estados: Estados
  acesas: Set<string>
  /** O Docker não respondeu (fechado, ou sem o Docker), com algum `servico` no desenho: para a faixa de avisos. */
  dockerFora: boolean
}

export function useVivo(desenho: Desenho, pastas: { appId: string; pasta: string }[]): Vivo {
  const execucoes = useExecucoes((s) => s.execucoes)
  const uso = useMonitor((s) => s.uso)
  const servico = temServico(desenho)
  const conteineres = useConteineres(servico)

  const calculados = useMemo(() => {
    const lista = Object.values(execucoes)
    const fontes: Record<string, FontesDoVivo> = {}
    for (const { appId, pasta } of pastas) {
      // Antes da primeira resposta do Docker, os serviços ficam sem ponto (e não "parados" por um instante).
      fontes[appId] = { pasta, portas: portasDoApp(lista, uso, appId, pasta), conteineres: conteineres ?? null }
    }
    return estadosDosCartoes(desenho, fontes)
  }, [desenho, pastas, execucoes, uso, conteineres])

  // O monitor manda uma amostra de 2 em 2 s: os mesmos estados ficam o mesmo objeto, e os cartões não desenham de novo.
  const chave = JSON.stringify(calculados)
  const estados = useMemo(() => JSON.parse(chave) as Estados, [chave])
  const acesas = useMemo(() => setasAcesas(desenho, estados), [desenho, estados])
  const dockerFora = servico && conteineres === null
  return useMemo(() => ({ estados, acesas, dockerFora }), [estados, acesas, dockerFora])
}

/** Os contêineres, enquanto `ativo`: `undefined` antes da primeira resposta, `null` com o Docker fora do ar. */
function useConteineres(ativo: boolean): Conteiner[] | null | undefined {
  const [conteineres, setConteineres] = useState<Conteiner[] | null | undefined>(undefined)

  useEffect(() => {
    if (!ativo) return
    let aberto = true
    let espera: number | undefined
    const perguntar = async () => {
      let resposta: Conteiner[] | null
      try {
        resposta = await api.conteineres()
      } catch (erro) {
        console.warn('os contêineres', erro)
        resposta = null
      }
      if (!aberto) return
      // A mesma resposta não desenha de novo.
      setConteineres((antes) => (JSON.stringify(antes) === JSON.stringify(resposta) ? antes : resposta))
      espera = window.setTimeout(perguntar, INTERVALO_MS)
    }
    void perguntar()
    return () => {
      aberto = false
      window.clearTimeout(espera)
      // A lista desta vez não vale para a próxima (o desenho que volta a ter serviço): até a resposta, sem ponto.
      setConteineres(undefined)
    }
  }, [ativo])

  return ativo ? conteineres : undefined
}
