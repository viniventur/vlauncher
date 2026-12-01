// O desenho no React Flow: o fundo pontilhado, os quadros, as zonas, os cartões e as setas, tudo parado onde o
// desenho põe. Arrastar move, a roda dá zoom no ponteiro, o duplo clique no fundo enquadra o mapa; os botões +, − e
// enquadrar ficam no canto. Enquadra ao abrir e quando o conjunto dos nós muda (não a cada recarga do arquivo).
// Clicar no fundo (ou numa zona, ou num quadro) solta o cartão escolhido; o Enter no cartão com o foco o escolhe. O
// cartão escolhido que ficou fora da vista (atrás da gaveta, que estreita o mapa) volta para ela. No modo fluxo, a
// bolinha anda por cima de tudo, a seta provisória do passo sem caminho entra no mapa enquanto ele está na tela, e o
// cartão do passo vem para a vista do mesmo jeito.

import {
  Background,
  BackgroundVariant,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type AriaLabelConfig,
  type EdgeTypes,
  type FitViewOptions,
  type NodeTypes,
} from '@xyflow/react'
import { Minus, Plus, Scan } from 'lucide-react'
import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent } from 'react'
import type { Desenho, SetaDesenhada } from '../../lib/arquitetura/desenho'
import { CARTAO } from '../../lib/arquitetura/grade'
import { Bolinha, type PropsDaBolinha } from './Bolinha'
import { Cartao } from './Cartao'
import { cartaoPeloTeclado, vistaQueMostra } from './cartoes'
import { useCanvas } from './contexto'
import { arestaDaSeta, chavesDosNos, elementosDoDesenho, type ArestaDoMapa, type NoDoMapa } from './elementos'
import { Quadro } from './Quadro'
import { PONTA, PONTA_ACESA, PONTA_FORTE, Seta } from './Seta'
import { Zona } from './Zona'

const TIPOS_DE_NO: NodeTypes = { cartao: Cartao, zona: Zona, quadro: Quadro }
const TIPOS_DE_ARESTA: EdgeTypes = { seta: Seta }

// O que o leitor de tela ouve no mapa, em português. O React Flow lê a descrição do nó focável na chave
// keyboardDisabled (com o teclado ligado); as duas dizem o mesmo.
const ACESSIBILIDADE: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default': 'Enter abre os detalhes do componente.',
  'node.a11yDescription.keyboardDisabled': 'Enter abre os detalhes do componente.',
  'edge.a11yDescription.default': 'Uma ligação entre dois componentes.',
}

// Um mapa pequeno não cresce além do tamanho de verdade dos cartões.
const ENQUADRAR: FitViewOptions = { padding: 0.15, maxZoom: 1 }

/** O tempo de um movimento da câmera; com as animações desligadas no Windows, nenhum. */
const andando = (ms: number) => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms)
const enquadrarAndando = (): FitViewOptions => ({ ...ENQUADRAR, duration: andando(300) })

/** O modo fluxo no mapa: a bolinha, a seta provisória do passo (se ele não tem caminho pelas setas) e o cartão dele. */
export interface FluxoNoGrafo extends PropsDaBolinha {
  provisoria: SetaDesenhada | null
  /** O cartão do passo atual, que fica à vista. */
  cartao: string
}

interface Props {
  desenho: Desenho
  fluxo: FluxoNoGrafo | null
}

export function Grafo(props: Props) {
  return (
    <ReactFlowProvider>
      <Prancheta {...props} />
    </ReactFlowProvider>
  )
}

function Prancheta({ desenho, fluxo }: Props) {
  const elementos = useMemo(() => elementosDoDesenho(desenho), [desenho])
  const { nos } = elementos
  const provisoria = fluxo?.provisoria ?? null
  const arestas = useMemo(
    () => (provisoria ? [...elementos.arestas, arestaDaSeta(provisoria, true)] : elementos.arestas),
    [elementos, provisoria],
  )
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

  const { escolhido, escolher } = useCanvas()
  // Só o Enter no próprio nó: o que sobe de um botão de dentro dele (o "↗ em X") é do botão.
  const escolherPeloTeclado = (e: KeyboardEvent) => {
    const no = (e.target as Element).closest<HTMLElement>('.react-flow__node-cartao')
    const chave = cartaoPeloTeclado(e.key, { no: no?.dataset.id ?? null, noProprio: no !== null && e.target === no })
    if (chave === null) return
    e.preventDefault()
    escolher(chave)
  }
  useMostrarCartao(desenho, escolhido)
  useMostrarCartao(desenho, fluxo?.cartao ?? null)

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
      // Arrastar já move o mapa; o espaço é do modo fluxo (pausa e continua), e o React Flow o seguraria.
      panActivationKeyCode={null}
      zoomOnDoubleClick={false}
      onDoubleClick={enquadrarPeloFundo}
      onPaneClick={() => escolher(null)}
      onKeyDown={escolherPeloTeclado}
      minZoom={0.2}
      maxZoom={2}
      fitView
      fitViewOptions={ENQUADRAR}
      proOptions={{ hideAttribution: true }}
      ariaLabelConfig={ACESSIBILIDADE}
      className="mapa-arquitetura"
    >
      <Pontas />
      <Background variant={BackgroundVariant.Dots} gap={24} size={1.6} color="var(--linha)" />
      <Controles />
      {fluxo && <Bolinha {...fluxo} />}
    </ReactFlow>
  )
}

/**
 * O cartão inteiro na vista (o escolhido, o do passo do fluxo, que pode ser o quadro de um app): quando ele muda e
 * quando a área do mapa muda de tamanho (a gaveta que abre estreita o mapa depois do clique). A câmera anda o mínimo,
 * sem mudar o zoom; o quadro maior que a área mostra o começo dele.
 */
function useMostrarCartao(desenho: Desenho, chave: string | null) {
  const { getViewport, setViewport } = useReactFlow()
  const largura = useStore((s) => s.width)
  const altura = useStore((s) => s.height)
  useEffect(() => {
    const cartao = desenho.cartoes.find((c) => c.chave === chave)
    const quadro = desenho.quadros.find((q) => q.chave === chave)
    const caixa = cartao ? { x: cartao.x, y: cartao.y, ...CARTAO } : quadro
    if (!caixa) return
    const vista = vistaQueMostra(caixa, getViewport(), { largura, altura })
    if (vista) void setViewport(vista, { duration: andando(300) })
    // O desenho que recarrega (o mesmo cartão em outro lugar) não mexe na câmera: só o cartão e o tamanho da área.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, largura, altura])
}

/** As pontas das setas: a de sempre na cor do traço, a da seta realçada um tom acima e a da acesa no destaque. */
function Pontas() {
  const pontas = [
    [PONTA, 'var(--texto-3)'],
    [PONTA_FORTE, 'var(--texto-2)'],
    [PONTA_ACESA, 'var(--destaque)'],
  ] as const
  return (
    <svg className="absolute size-0" aria-hidden="true">
      <defs>
        {pontas.map(([id, cor]) => (
          <marker
            key={id}
            id={id}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="9"
            markerHeight="9"
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
          >
            <path d="M1.5 1.5 L9 5 L1.5 8.5 Z" style={{ fill: cor, stroke: cor, strokeLinejoin: 'round' }} />
          </marker>
        ))}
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
