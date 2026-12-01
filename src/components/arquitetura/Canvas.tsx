// O canvas da arquitetura, em tela cheia por cima da galeria e dos painéis: o mapa de um app, ou os mapas dos apps
// de um subgrupo juntos, um quadro por app. Carrega sob demanda (src/components/Arquitetura.tsx), com o React Flow
// e o CSS dele. O Esc fecha (as tarefas seguintes põem a gaveta e o fluxo antes).

import '@xyflow/react/dist/base.css'
import '../../styles/arquitetura.css'
import { Network } from 'lucide-react'
import { useEffect, useMemo, type ReactNode } from 'react'
import { desenhar } from '../../lib/arquitetura/desenho'
import { ARQUIVO_DO_MAPA } from '../../lib/arquitetura/formato'
import { acharApp, useConfig } from '../../lib/config'
import { acharSubgrupo, appsDoSubgrupo } from '../../lib/subgrupos'
import type { App, Config, Grupo, Subgrupo } from '../../lib/tipos'
import { useUi, type AlvoDaArquitetura } from '../../lib/ui'
import { Capa } from '../Capa'
import { Mosaico } from '../Mosaico'
import { Cabecalho } from './Cabecalho'
import { Grafo } from './Grafo'
import { CARREGANDO, appDoRepositorio, entradasDoDesenho, lugarNoMapa, situacaoDoApp, type Situacao } from './mapas'
import { useMapas } from './useMapas'

export default function Canvas({ alvo }: { alvo: AlvoDaArquitetura }) {
  const abrirArquitetura = useUi((s) => s.abrirArquitetura)
  const algumDialogo = useUi((s) => s.dialogo !== null || s.buscaAberta)

  useEffect(() => {
    if (algumDialogo) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) abrirArquitetura(null)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [algumDialogo, abrirArquitetura])

  // Outro alvo (o cartão de referência abre o mapa do outro app) começa do zero: as leituras e o enquadrar.
  const chave = `${alvo.tipo}:${alvo.id}:${JSON.stringify(alvo.pastas ?? {})}`
  return (
    <section className="canvas-arquitetura vidro vidro-opaco aparece fixed inset-0 z-40 flex flex-col bg-fundo" aria-label="Arquitetura">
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
  const aberto = useMemo(() => acharAlvo(config, alvo), [config, alvo])
  const apps = aberto?.apps ?? SEM_APPS
  const pastas = useMemo(() => apps.map((app) => ({ appId: app.id, pasta: lugarNoMapa(app, alvo).pasta })), [apps, alvo])
  const mapas = useMapas(pastas)
  const desenho = useMemo(
    () =>
      desenhar(entradasDoDesenho(apps, alvo, mapas), {
        quadros: alvo.tipo === 'subgrupo',
        appDoRepositorio: (repositorio) => appDoRepositorio(config, repositorio),
      }),
    [apps, alvo, mapas, config],
  )

  if (!aberto) {
    return (
      <>
        <Cabecalho capa={null} nome="Arquitetura" arquivo={ARQUIVO_DO_MAPA} modificado={null} />
        <Estado titulo={alvo.tipo === 'app' ? 'Este app não está mais no launcher.' : 'Este subgrupo não está mais no launcher.'} />
      </>
    )
  }

  let situacao: Situacao
  let cabecalho: ReactNode
  if (aberto.tipo === 'app') {
    const { app } = aberto
    const mapa = mapas[app.id] ?? CARREGANDO
    situacao = situacaoDoApp(mapa)
    cabecalho = (
      <Cabecalho
        capa={<Capa nome={app.nome} imagem={app.imagem} ajuste={app.ajuste} tamanho="pequena" className="aspect-[16/10] rounded-md" />}
        nome={app.nome}
        local={lugarNoMapa(app, alvo).local}
        linha={mapa.ultimaBoa?.resumo}
        arquivo={ARQUIVO_DO_MAPA}
        modificado={mapa.modificado}
      />
    )
  } else {
    // O subgrupo espera a primeira leitura de todos: os quadros não pulam de lugar enquanto chegam.
    situacao = apps.every((a) => mapas[a.id]) ? { tipo: 'desenho' } : { tipo: 'carregando' }
    const datas = apps.flatMap((a) => mapas[a.id]?.modificado ?? [])
    // Na ordem dos quadros, da esquerda para a direita (quem aponta para o outro repositório vem antes).
    const naOrdem = desenho.quadros.flatMap((q) => apps.find((a) => a.id === q.appId) ?? [])
    cabecalho = (
      <Cabecalho
        capa={<Mosaico apps={naOrdem} className="rounded-md" />}
        nome={aberto.subgrupo.nome}
        linha={naOrdem.map((a) => a.nome).join(' · ')}
        arquivo={`${ARQUIVO_DO_MAPA} de cada app`}
        modificado={datas.length > 0 ? Math.max(...datas) : null}
      />
    )
  }

  return (
    <>
      {cabecalho}
      <div className="relative min-h-0 flex-1">
        <Corpo situacao={situacao} pasta={aberto.tipo === 'app' ? lugarNoMapa(aberto.app, alvo).pasta : ''} vazio={desenho.cartoes.length + desenho.quadros.length === 0}>
          <Grafo desenho={desenho} />
        </Corpo>
      </div>
    </>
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
        />
      )
    case 'pastaSumiu':
      return <Estado titulo={`A pasta ${pasta} não existe mais.`} detalhe="Escolha outra em Onde rodar, no painel do app." />
    case 'erro':
      return <Estado titulo={situacao.mensagem} />
    case 'quebrado':
      return <Estado titulo={`O arquivo tem um erro: ${minuscula(situacao.problema)}.`} detalhe="Assim que ele abrir de novo, o mapa aparece aqui." />
    case 'desenho':
      if (vazio) {
        return <Estado titulo="O mapa ainda não tem nenhum componente." detalhe={`Os cartões vêm da lista "componentes" do ${ARQUIVO_DO_MAPA}.`} />
      }
      return children
  }
}

function Estado({ titulo, detalhe }: { titulo: string; detalhe?: string }) {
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
      </div>
    </div>
  )
}
