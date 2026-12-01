// O docs/arquitetura.json de cada app aberto no canvas, perguntado ao núcleo ao abrir e de 2 em 2 s. A pergunta
// leva a data da última leitura: sem mudança, o núcleo responde `igual` e nada se desenha de novo. A próxima só sai
// depois que a anterior voltar.

import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { CARREGANDO, aplicarLeitura, conhecidoDe, falhaNaLeitura, type MapaDoApp } from './mapas'

const INTERVALO_MS = 2000

/** O mapa de cada app, pelo id. Antes da primeira resposta, o app não está aqui (ainda carregando). */
export function useMapas(pastas: { appId: string; pasta: string }[]): Record<string, MapaDoApp> {
  const [mapas, setMapas] = useState<Record<string, MapaDoApp>>({})
  // Só o conteúdo importa: a lista chega nova a cada desenho do canvas.
  const chave = JSON.stringify(pastas.map(({ appId, pasta }) => [appId, pasta]))

  useEffect(() => {
    let ativo = true
    const esperas = new Map<string, number>()
    for (const [appId, pasta] of JSON.parse(chave) as [string, string][]) {
      let atual = CARREGANDO
      const ler = async () => {
        let novo: MapaDoApp
        try {
          novo = aplicarLeitura(atual, await api.lerMapa(pasta, conhecidoDe(atual)))
        } catch (erro) {
          novo = falhaNaLeitura(atual, erro)
        }
        if (!ativo) return
        if (novo !== atual) {
          atual = novo
          setMapas((m) => ({ ...m, [appId]: novo }))
        }
        esperas.set(appId, window.setTimeout(ler, INTERVALO_MS))
      }
      void ler()
    }
    return () => {
      ativo = false
      for (const espera of esperas.values()) window.clearTimeout(espera)
    }
  }, [chave])

  return mapas
}
