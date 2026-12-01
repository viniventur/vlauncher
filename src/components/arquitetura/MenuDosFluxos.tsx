// O menu Fluxos do cabeçalho do canvas: os fluxos do desenho, pelo nome (no mapa juntado, com o app na frente).
// Escolher um entra no modo fluxo. Sem fluxos, o botão não aparece.

import { ChevronDown, Play, Route } from 'lucide-react'
import type { FluxoDesenhado } from '../../lib/arquitetura/desenho'
import { Menu } from '../Flutuante'

export function MenuDosFluxos({ fluxos, ver }: { fluxos: FluxoDesenhado[]; ver(chave: string): void }) {
  if (fluxos.length === 0) return null
  return (
    <Menu
      titulo="Ver passo a passo"
      // Do tamanho dos nomes (no mapa juntado, com o app na frente), sem quebrar a linha, até um limite.
      className="w-max max-w-[min(26rem,calc(100vw-4rem))]"
      gatilho={(abrir, aberto) => (
        <button className="botao-2 pequeno [&>svg]:size-3.5" onClick={abrir} aria-expanded={aberto} aria-haspopup="menu">
          <Route /> Fluxos <ChevronDown className="-mr-0.5 size-3! opacity-70" />
        </button>
      )}
      itens={fluxos.map((f) => ({ rotulo: f.nome, icone: <Play />, acao: () => ver(f.chave) }))}
    />
  )
}
