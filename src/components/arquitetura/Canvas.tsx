// O canvas da arquitetura, em tela cheia por cima da galeria e dos painéis: o mapa de um app, ou os mapas dos apps
// de um subgrupo juntos, um quadro por app. Carrega sob demanda (src/components/Arquitetura.tsx), com o React Flow
// e o CSS dele. Clicar num cartão abre a gaveta dele à direita; o mouse sobre um cartão realça as setas dele; o que
// está rodando acende (o useVivo). O menu Fluxos (ou o ▶ da gaveta) entra no modo fluxo (o useFluxo): a bolinha anda
// pelas setas, o cartão do passo acende e a barra embaixo diz o passo. O Esc fecha o que está por cima: a gaveta, o
// modo fluxo e, sem eles, o canvas. O Claude Code gera, atualiza e corrige o mapa (o BotaoDoClaude, no estado vazio,
// no cabeçalho, nos quadros e na faixa de avisos, que diz o que a leitura e o git sabem: a Faixa e o useSituacao).

import '@xyflow/react/dist/base.css'
import '../../styles/arquitetura.css'
import { Network } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from '../../lib/api'
import { desenhar } from '../../lib/arquitetura/desenho'
import { ARQUIVO_DO_MAPA } from '../../lib/arquitetura/formato'
import { acharApp, useConfig } from '../../lib/config'
import { acharSubgrupo, appsDoSubgrupo } from '../../lib/subgrupos'
import type { App, Config, Grupo, Subgrupo } from '../../lib/tipos'
import { useUi, type AlvoDaArquitetura } from '../../lib/ui'
import { Capa } from '../Capa'
import { Mosaico } from '../Mosaico'
import { BarraDoFluxo } from './BarraDoFluxo'
import { BotaoDoArquivo } from './BotaoDoArquivo'
import { BotaoDoClaude } from './BotaoDoClaude'
import { Cabecalho } from './Cabecalho'
import { setasDoCartao } from './cartoes'
import { ContextoDoCanvas, type AppNoCanvas, type EstadoDoCanvas } from './contexto'
import { Faixa } from './Faixa'
import { pausadoNoPasso } from './fluxo'
import { Gaveta } from './Gaveta'
import { Grafo, type FluxoNoGrafo } from './Grafo'
import { CARREGANDO, appDoRepositorio, dataDoMapa, entradasDoDesenho, lugarNoMapa, situacaoDoApp, type Situacao } from './mapas'
import { MenuDosFluxos } from './MenuDosFluxos'
import { useFluxo } from './useFluxo'
import { useMapas } from './useMapas'
import { useSituacao } from './useSituacao'
import { useVivo } from './useVivo'

export default function Canvas({ alvo }: { alvo: AlvoDaArquitetura }) {
  const secao = useRef<HTMLElement>(null)
  // Outro alvo (o cartão de referência abre o mapa do outro app) começa do zero: as leituras e o enquadrar.
  const chave = `${alvo.tipo}:${alvo.id}:${JSON.stringify(alvo.pastas ?? {})}`

  // O foco vem para o canvas ao abrir e a cada mapa novo: o que fica atrás está inerte (App.tsx), e o botão que
  // trocou o mapa (o do cartão de referência) saiu da página.
  useEffect(() => {
    secao.current?.focus({ preventScroll: true })
  }, [chave])

  return (
    <section
      ref={secao}
      tabIndex={-1}
      className="canvas-arquitetura vidro vidro-opaco aparece fixed inset-0 z-40 flex flex-col bg-fundo outline-none"
      aria-label="Arquitetura"
    >
      <Conteudo key={chave} alvo={alvo} />
    </section>
  )
}

type Aberto = { apps: App[]; grupo: Grupo } & ({ tipo: 'app'; app: App } | { tipo: 'subgrupo'; subgrupo: Subgrupo })

function acharAlvo(config: Config, alvo: AlvoDaArquitetura): Aberto | null {
  if (alvo.tipo === 'app') {
    const achado = acharApp(config, alvo.id)
    return achado && { tipo: 'app', app: achado.app, apps: [achado.app], grupo: achado.grupo }
  }
  const achado = acharSubgrupo(config, alvo.id)
  return achado && { tipo: 'subgrupo', subgrupo: achado.subgrupo, apps: appsDoSubgrupo(achado.subgrupo, achado.grupo), grupo: achado.grupo }
}

const SEM_APPS: App[] = []

function Conteudo({ alvo }: { alvo: AlvoDaArquitetura }) {
  const config = useConfig((s) => s.config)
  const abrirArquitetura = useUi((s) => s.abrirArquitetura)
  const algumDialogo = useUi((s) => s.dialogo !== null || s.buscaAberta)
  const aberto = useMemo(() => acharAlvo(config, alvo), [config, alvo])
  const apps = aberto?.apps ?? SEM_APPS
  const pastas = useMemo(() => apps.map((app) => ({ appId: app.id, pasta: lugarNoMapa(app, alvo).pasta })), [apps, alvo])
  const mapas = useMapas(pastas)
  // O git de cada mapa: ao abrir e quando a data do arquivo muda.
  const situacoes = useSituacao(pastas.map((p) => ({ ...p, modificado: mapas[p.appId]?.modificado ?? null })))
  const desenho = useMemo(
    () =>
      desenhar(entradasDoDesenho(apps, alvo, mapas), {
        quadros: alvo.tipo === 'subgrupo',
        appDoRepositorio: (repositorio) => appDoRepositorio(config, repositorio),
      }),
    [apps, alvo, mapas, config],
  )
  const vivo = useVivo(desenho, pastas)
  // O caminho do vl, para o fim dos pedidos ao Claude Code: uma pergunta ao núcleo por canvas, na primeira vez.
  const [caminhoDoVl] = useState(() => {
    let pergunta: Promise<string | null> | undefined
    return () =>
      (pergunta ??= api.caminhoDoVl().catch((erro: unknown) => {
        console.warn('o caminho do vl', erro)
        return null
      }))
  })
  const porApp = useMemo(
    () =>
      Object.fromEntries(
        pastas.map(({ appId, pasta }): [string, AppNoCanvas] => [
          appId,
          { pasta, ausente: mapas[appId]?.leitura === 'ausente', mudaram: situacoes[appId]?.mudaram ?? [] },
        ]),
      ),
    [pastas, mapas, situacoes],
  )
  // O modo fluxo; o `?fluxo=&passo=` do modo de exemplo já abre nele, pausado.
  const [fluxoInicial] = useState(() => (alvo.fluxo ? pausadoNoPasso(alvo.fluxo.chave, alvo.fluxo.passo) : null))
  const modoFluxo = useFluxo(desenho, fluxoInicial, !algumDialogo)
  const { estado: noFluxo, fluxo, viagem, pouso, destaque, despachar, ver, chegar } = modoFluxo

  // O cartão escolhido (o da gaveta) e o que está sob o mouse. O que sumiu do arquivo deixa de contar.
  const [escolhido, escolher] = useState<string | null>(alvo.cartao ?? null)
  const [sobre, passar] = useState<string | null>(null)
  const existe = (chave: string | null) => (chave !== null && desenho.cartoes.some((c) => c.chave === chave) ? chave : null)
  const cartaoEscolhido = desenho.cartoes.find((c) => c.chave === escolhido) ?? null
  // O realce: as setas do cartão sob o mouse e, sem ele, as do escolhido, enquanto a gaveta está aberta. No modo
  // fluxo, nenhum: quem acende é o fluxo.
  const emFoco = noFluxo ? null : (existe(sobre) ?? cartaoEscolhido?.chave ?? null)
  const realcadas = useMemo(() => (emFoco === null ? null : setasDoCartao(desenho, emFoco)), [desenho, emFoco])
  const contexto = useMemo<EstadoDoCanvas>(
    () => ({
      estados: vivo.estados,
      acesas: vivo.acesas,
      escolhido: cartaoEscolhido?.chave ?? null,
      realcadas,
      fluxo: destaque,
      escolher,
      passar,
      verFluxo: ver,
      porApp,
      caminhoDoVl,
    }),
    [vivo, cartaoEscolhido, realcadas, destaque, ver, porApp, caminhoDoVl],
  )

  // O Esc fecha o que está por cima: a gaveta, o modo fluxo e, sem eles, o canvas. Com um diálogo ou a busca abertos,
  // o Esc é deles.
  const comGaveta = cartaoEscolhido !== null
  const comFluxo = noFluxo !== null
  useEffect(() => {
    if (algumDialogo) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (comGaveta) escolher(null)
      else if (comFluxo) despachar({ tipo: 'sair' })
      else abrirArquitetura(null)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [algumDialogo, comGaveta, comFluxo, despachar, abrirArquitetura])

  // O que o Grafo precisa do modo fluxo: a bolinha, a seta provisória e o cartão do passo.
  const fluxoNoGrafo: FluxoNoGrafo | null =
    noFluxo && fluxo && viagem && pouso
      ? {
          fluxo: noFluxo.chave,
          passo: noFluxo.passo,
          viajando: noFluxo.viajando,
          pausado: noFluxo.pausado,
          trechos: viagem.trechos,
          pouso,
          chegar,
          provisoria: viagem.provisoria,
          cartao: fluxo.passos[noFluxo.passo]!.em,
        }
      : null
  const menu = <MenuDosFluxos fluxos={desenho.fluxos} ver={ver} />

  if (!aberto) {
    return (
      <>
        <Cabecalho capa={null} nome="Arquitetura" arquivo={ARQUIVO_DO_MAPA} modificado={null} />
        <Estado titulo={alvo.tipo === 'app' ? 'Este app não está mais no launcher.' : 'Este subgrupo não está mais no launcher.'} />
      </>
    )
  }

  // Os apps na ordem dos quadros, da esquerda para a direita (quem aponta para o outro repositório vem antes): no
  // cabeçalho e na faixa do subgrupo.
  const naOrdem = aberto.tipo === 'app' ? apps : desenho.quadros.flatMap((q) => apps.find((a) => a.id === q.appId) ?? [])
  let situacao: Situacao
  let cabecalho: ReactNode
  if (aberto.tipo === 'app') {
    const { app } = aberto
    const mapa = mapas[app.id] ?? CARREGANDO
    const { pasta, local } = lugarNoMapa(app, alvo)
    situacao = situacaoDoApp(mapa)
    cabecalho = (
      <Cabecalho
        capa={<Capa nome={app.nome} imagem={app.imagem} ajuste={app.ajuste} tamanho="pequena" className="aspect-[16/10] rounded-md" />}
        nome={app.nome}
        local={local}
        linha={mapa.ultimaBoa?.resumo}
        arquivo={ARQUIVO_DO_MAPA}
        modificado={dataDoMapa(mapa.modificado, situacoes[app.id])}
        acoes={
          <>
            {menu}
            {mapa.ultimaBoa && (
              <BotaoDoClaude
                pasta={pasta}
                pedido={{ tipo: 'atualizar', mudaram: situacoes[app.id]?.mudaram }}
                rotulo="Atualizar com o Claude Code"
                estilo="botao-2"
                pequeno
              />
            )}
            {/* O arquivo existe (mesmo quebrado ou grande demais): dá para abri-lo. */}
            {(mapa.leitura === 'lido' || mapa.leitura === 'erro') && <BotaoDoArquivo pasta={pasta} />}
          </>
        }
      />
    )
  } else {
    // O subgrupo espera a primeira leitura de todos: os quadros não pulam de lugar enquanto chegam.
    situacao = apps.every((a) => mapas[a.id]) ? { tipo: 'desenho' } : { tipo: 'carregando' }
    const datas = apps.flatMap((a) => dataDoMapa(mapas[a.id]?.modificado ?? null, situacoes[a.id]) ?? [])
    cabecalho = (
      <Cabecalho
        capa={<Mosaico apps={naOrdem} className="rounded-md" />}
        nome={aberto.subgrupo.nome}
        linha={naOrdem.map((a) => a.nome).join(' · ')}
        arquivo={`${ARQUIVO_DO_MAPA} de cada app`}
        modificado={datas.length > 0 ? Math.max(...datas) : null}
        acoes={menu}
      />
    )
  }

  const vazio = desenho.cartoes.length + desenho.quadros.length === 0
  // A pasta do app do cartão escolhido, a mesma da leitura: num quadro, a do app dele.
  const pastaDaGaveta = pastas.find((p) => p.appId === cartaoEscolhido?.appId)?.pasta
  const naFaixa = naOrdem.map((app) => ({ app, pasta: lugarNoMapa(app, alvo).pasta, mapa: mapas[app.id], situacao: situacoes[app.id] }))
  return (
    <ContextoDoCanvas value={contexto}>
      {cabecalho}
      <Faixa apps={naFaixa} desenho={desenho} juntar={aberto.tipo === 'subgrupo'} dockerFora={vivo.dockerFora} />
      {/* A gaveta fica ao lado do mapa, não por cima: os botões do canto continuam à vista. */}
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <Corpo situacao={situacao} pasta={aberto.tipo === 'app' ? lugarNoMapa(aberto.app, alvo).pasta : ''} vazio={vazio}>
            <Grafo desenho={desenho} fluxo={fluxoNoGrafo} />
            {noFluxo && fluxo && (
              <BarraDoFluxo nome={fluxo.nome} estado={noFluxo} total={modoFluxo.total} texto={modoFluxo.texto} despachar={despachar} />
            )}
          </Corpo>
        </div>
        {cartaoEscolhido && pastaDaGaveta !== undefined && (
          <Gaveta cartao={cartaoEscolhido} desenho={desenho} pasta={pastaDaGaveta} />
        )}
      </div>
    </ContextoDoCanvas>
  )
}

const minuscula = (texto: string) => texto.charAt(0).toLowerCase() + texto.slice(1)

/** O desenho, ou o porquê de não haver um. */
function Corpo({ situacao, pasta, vazio, children }: { situacao: Situacao; pasta: string; vazio: boolean; children: ReactNode }) {
  switch (situacao.tipo) {
    case 'carregando':
      return <div className="fundo-pontilhado absolute inset-0" />
    case 'ausente':
      return (
        <Estado
          titulo="Este projeto ainda não tem o mapa da arquitetura."
          detalhe={`O mapa fica em ${ARQUIVO_DO_MAPA}, na pasta do app, e quem o desenha é o Claude Code, com a skill vlauncher-arquitetura. Assim que o arquivo aparecer, ele entra aqui.`}
          acao={<BotaoDoClaude pasta={pasta} pedido={{ tipo: 'gerar' }} rotulo="Gerar com o Claude Code" estilo="botao" lado="esquerda" />}
          nota={`O Claude lê o projeto e escreve o ${ARQUIVO_DO_MAPA}.`}
        />
      )
    case 'pastaSumiu':
      return <Estado titulo={`A pasta ${pasta} não existe mais.`} detalhe="Escolha outra em Onde rodar, no painel do app." />
    case 'erro':
      return <Estado titulo={situacao.mensagem} />
    case 'quebrado':
      return (
        <Estado
          titulo={`O arquivo tem um erro: ${minuscula(situacao.problema)}.`}
          detalhe="Assim que ele abrir de novo, o mapa aparece aqui."
          acao={
            <BotaoDoClaude
              pasta={pasta}
              // Sem versão boa, o arquivo não abriu: é um erro só (o JSON, ou o que não é um objeto).
              pedido={{ tipo: 'corrigir', problemas: [situacao.problema] }}
              rotulo="Corrigir com o Claude Code"
              estilo="botao"
              lado="esquerda"
            />
          }
        />
      )
    case 'desenho':
      if (vazio) {
        return <Estado titulo="O mapa ainda não tem nenhum componente." detalhe={`Os cartões vêm da lista "componentes" do ${ARQUIVO_DO_MAPA}.`} />
      }
      return children
  }
}

/** O lugar do desenho sem desenho: o porquê e, quando dá, o que fazer (o botão do Claude Code, com a nota embaixo). */
function Estado({ titulo, detalhe, acao, nota }: { titulo: string; detalhe?: string; acao?: ReactNode; nota?: string }) {
  return (
    <div className="fundo-pontilhado absolute inset-0 grid place-items-center overflow-y-auto px-8 pb-[8vh]">
      <div className="grid max-w-[34rem] justify-items-start gap-5">
        <span className="estado-ladrilho grid size-12 place-items-center rounded-xl text-texto-3">
          <Network className="size-6" strokeWidth={1.5} />
        </span>
        <div data-selecionavel>
          <h3 className="text-subtitulo">{titulo}</h3>
          {detalhe && <p className="mt-2 text-texto-2">{detalhe}</p>}
        </div>
        {acao && (
          <div className="grid justify-items-start gap-2">
            {acao}
            {nota && <p className="text-legenda text-texto-3">{nota}</p>}
          </div>
        )}
      </div>
    </div>
  )
}
