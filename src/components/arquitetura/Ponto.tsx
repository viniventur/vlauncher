// O ponto do estado ao vivo, no canto do cartão e na gaveta: rodando, o ciano que pulsa (o mesmo do resto do
// launcher); subindo, o âmbar; com falha, a cor do erro; parado, um anel vazio. O nome do estado vai na dica (e,
// na gaveta, escrito ao lado).

import type { Estado } from '../../lib/arquitetura/vivo'
import { ROTULO_DO_ESTADO } from './cartoes'

const FORMA: Record<Estado, string> = {
  rodando: 'ponto-vivo',
  subindo: 'size-2 rounded-full bg-[var(--subindo)]',
  falha: 'size-2 rounded-full bg-erro',
  parado: 'size-2 rounded-full border-[1.5px] border-texto-3',
}

export function Ponto({ estado, className = '' }: { estado: Estado; className?: string }) {
  const rotulo = ROTULO_DO_ESTADO[estado]
  return <span title={rotulo} className={`inline-block shrink-0 ${FORMA[estado]} ${className}`} />
}
