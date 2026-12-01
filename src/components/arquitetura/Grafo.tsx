// O desenho no React Flow: o fundo pontilhado, os quadros, as zonas, os cartões e as setas, tudo parado onde o
// desenho põe. Arrastar move, a roda dá zoom no ponteiro, o duplo clique no fundo enquadra o mapa; os botões +, − e
// enquadrar ficam no canto. Enquadra ao abrir e quando o conjunto dos nós muda (não a cada recarga do arquivo).

import {
  Background,
  BackgroundVariant,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeTypes,
  type FitViewOptions,
  type NodeTypes,
} from '@xyflow/react'
import { Minus, Plus, Scan } from 'lucide-react'
import { useEffect, useMemo, useRef, type MouseEvent } from 'react'
import type { Desenho } from '../../lib/arquitetura/desenho'
import { Cartao } from './Cartao'
import { chavesDosNos, elementosDoDesenho, type ArestaDoMapa, type NoDoMapa } from './elementos'
import { Quadro } from './Quadro'
import { PONTA, Seta } from './Seta'
import { Zona } from './Zona'

const TIPOS_DE_NO: NodeTypes = { cartao: Cartao, zona: Zona, quadro: Quadro }
const TIPOS_DE_ARESTA: EdgeTypes = { seta: Seta }

// Um mapa pequeno não cresce além do tamanho de verdade dos cartões.
const ENQUADRAR: FitViewOptions = { padding: 0.15, maxZoom: 1 }

/** O tempo de um movimento da câmera; com as animações desligadas no Windows, nenhum. */
const andando = (ms: number) => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms)
const enquadrarAndando = (): FitViewOptions => ({ ...ENQUADRAR, duration: andando(300) })

export function Grafo({ desenho }: { desenho: Desenho }) {
  return (
    <ReactFlowProvider>
      <Prancheta desenho={desenho} />
    </ReactFlowProvider>
  )
}

function Prancheta({ desenho }: { desenho: Desenho }) {
  const { nos, arestas } = useMemo(() => elementosDoDesenho(desenho), [desenho])
  const { fitView } = useReactFlow()

  // O primeiro enquadrar é o `fitView` do ReactFlow; depois, só quando entra ou sai um nó.
  const chaves = chavesDosNos(nos)
  const anteriores = useRef(chaves)
  useEffect(() => {
    if (anteriores.current === chaves) return
    anteriores.current = chaves
    void fitView(enquadrarAndando())
  }, [chaves, fitView])

  const enquadrarPeloFundo = (e: MouseEvent) => {
    if ((e.target as Element).closest('.react-flow__pane')) void fitView(enquadrarAndando())
  }

  return (
    <ReactFlow<NoDoMapa, ArestaDoMapa>
      nodes={nos}
      edges={arestas}
      nodeTypes={TIPOS_DE_NO}
      edgeTypes={TIPOS_DE_ARESTA}
      nodesDraggable={false}
      nodesConnectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      elementsSelectable={false}
      deleteKeyCode={null}
      selectionKeyCode={null}
      multiSelectionKeyCode={null}
      zoomOnDoubleClick={false}
      onDoubleClick={enquadrarPeloFundo}
      minZoom={0.2}
      maxZoom={2}
      fitView
      fitViewOptions={ENQUADRAR}
      proOptions={{ hideAttribution: true }}
      className="mapa-arquitetura"
    >
      <Pontas />
      <Background variant={BackgroundVariant.Dots} gap={24} size={1.6} color="var(--linha)" />
      <Controles />
    </ReactFlow>
  )
}

/** A ponta das setas: um marcador só, na cor do traço, para todas. */
function Pontas() {
  return (
    <svg className="absolute size-0" aria-hidden="true">
      <defs>
        <marker
          id={PONTA}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="9"
          markerHeight="9"
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d="M1.5 1.5 L9 5 L1.5 8.5 Z" style={{ fill: 'var(--texto-3)', stroke: 'var(--texto-3)', strokeLinejoin: 'round' }} />
        </marker>
      </defs>
    </svg>
  )
}

function Controles() {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  return (
    <Panel position="bottom-right" className="vidro vidro-opaco flex items-center gap-0.5 rounded-full border border-linha bg-elevada p-1">
      <button className="icone-botao pequeno" onClick={() => void zoomIn({ duration: andando(200) })} aria-label="Aproximar" title="Aproximar">
        <Plus className="size-4" />
      </button>
      <button className="icone-botao pequeno" onClick={() => void zoomOut({ duration: andando(200) })} aria-label="Afastar" title="Afastar">
        <Minus className="size-4" />
      </button>
      <button
        className="icone-botao pequeno"
        onClick={() => void fitView(enquadrarAndando())}
        aria-label="Enquadrar o mapa"
        title="Enquadrar o mapa (duplo clique no fundo)"
      >
        <Scan className="size-4" />
      </button>
    </Panel>
  )
}
