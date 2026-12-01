// O que o git diz do mapa de cada app aberto no canvas (a base, se ele está sendo editado e o que mudou depois dele),
// perguntado ao núcleo ao abrir e quando a data do arquivo daquele app muda: a recarga igual não pergunta de novo. O
// app sem arquivo não pergunta. Sem git, ou com erro, `null`: sem aviso.

import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import type { SituacaoDoMapa } from '../../lib/tipos'

/** A situação de cada app, pelo id. Antes da resposta, o app não está aqui. */
export function useSituacao(mapas: { appId: string; pasta: string; modificado: number | null }[]): Record<string, SituacaoDoMapa | null> {
  const [situacoes, setSituacoes] = useState<Record<string, SituacaoDoMapa | null>>({})
  // A última pergunta de cada app (a pasta e a data do arquivo): a resposta de uma pergunta mais velha não vale.
  const perguntas = useRef(new Map<string, string>())
  // Só o conteúdo importa: a lista chega nova a cada desenho do canvas.
  const chave = JSON.stringify(mapas.flatMap(({ appId, pasta, modificado }) => (modificado === null ? [] : [[appId, pasta, modificado]])))

  useEffect(() => {
    const feitas = perguntas.current
    const atuais = JSON.parse(chave) as [string, string, number][]
    // O arquivo que sumiu esquece a pergunta e a resposta: se ele voltar, pergunta de novo, sem mostrar a base antiga
    // enquanto isso.
    const sumiram = [...feitas.keys()].filter((appId) => !atuais.some(([id]) => id === appId))
    for (const appId of sumiram) feitas.delete(appId)
    if (sumiram.length > 0) setSituacoes((s) => Object.fromEntries(Object.entries(s).filter(([appId]) => !sumiram.includes(appId))))
    for (const [appId, pasta, modificado] of atuais) {
      const marca = `${pasta}\n${modificado}`
      if (feitas.get(appId) === marca) continue
      feitas.set(appId, marca)
      void api
        .situacaoDoMapa(pasta)
        .catch((erro: unknown) => {
          console.warn('a situação do mapa pelo git', erro)
          return null
        })
        .then((situacao) => {
          if (feitas.get(appId) === marca) setSituacoes((s) => ({ ...s, [appId]: situacao }))
        })
    }
  }, [chave])

  // O canvas que fecha deixa as respostas que ainda vêm sem efeito.
  useEffect(() => {
    const feitas = perguntas.current
    return () => feitas.clear()
  }, [])

  return situacoes
}
