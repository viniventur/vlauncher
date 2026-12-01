// A gaveta do cartão escolhido, à direita, dentro do canvas: o ícone, o nome e o papel; o estado ao vivo e, rodando
// com porta, o endereço; a descrição; as tecnologias; as pastas, que abrem no VS Code (na pasta de onde o mapa veio;
// a que sairia dela fica desabilitada); o endereço de fora; quem ele chama e quem o chama (clicar escolhe aquele cartão); e os fluxos que passam por ele,
// cada um com o ▶, que o percorre no mapa. O ✕, o Esc ou um clique no fundo do mapa fecham. Num quadro, a pasta é a
// do app do cartão.

import { ArrowUpRight, Code, ExternalLink, Play, X } from 'lucide-react'
import { createElement, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { api } from '../../lib/api'
import type { CartaoDesenhado, Desenho } from '../../lib/arquitetura/desenho'
import { iconeDe } from '../../lib/arquitetura/icones'
import { avisarErro } from '../../lib/avisos'
import { urlCurta } from '../../lib/texto'
import { useUi } from '../../lib/ui'
import { ROTULO_DO_ESTADO, caminhoNaPasta, fluxosDoCartao, vizinhos, type Vizinho } from './cartoes'
import { useCanvas } from './contexto'
import { Ponto } from './Ponto'

interface Props {
  cartao: CartaoDesenhado
  desenho: Desenho
  /** A pasta do app do cartão: a mesma de onde o mapa foi lido. */
  pasta: string
}

/** A linha clicável da gaveta (uma pasta, um vizinho): o fundo acende no mouse, como os itens dos menus. */
const LINHA = 'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[color-mix(in_oklch,var(--texto)_8%,transparent)]'

export function Gaveta({ cartao, desenho, pasta }: Props) {
  const { chave, componente, referencia } = cartao
  const { estados, escolher, verFluxo } = useCanvas()
  const abrirArquitetura = useUi((s) => s.abrirArquitetura)
  const estado = estados[chave] ?? null
  const { chama, chamadoPor } = useMemo(() => vizinhos(desenho, chave), [desenho, chave])
  const fluxos = useMemo(() => fluxosDoCartao(desenho, chave), [desenho, chave])
  const porta = componente.vivo?.porta
  const endereco = estado === 'rodando' && porta !== undefined ? `http://localhost:${porta}` : null
  const gaveta = useFocoDaGaveta(chave)

  return (
    <aside
      ref={gaveta}
      tabIndex={-1}
      className="vidro vidro-opaco entra-painel w-[22rem] shrink-0 overflow-y-auto border-l border-linha bg-elevada outline-none"
      aria-label={`Detalhe de ${componente.nome}`}
    >
      <header className="flex items-start gap-3.5 px-6 pt-6">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-texto text-fundo">
          {createElement(iconeDe(componente.icone), { className: 'size-5', strokeWidth: 1.75 })}
        </span>
        <div className="min-w-0 flex-1" data-selecionavel>
          <h3 className="text-[1.1875rem] leading-tight font-semibold">{componente.nome}</h3>
          {componente.papel && <p className="mt-1 text-apoio text-texto-2">{componente.papel}</p>}
        </div>
        <button className="icone-botao -mt-1.5 -mr-2.5" onClick={() => escolher(null)} aria-label="Fechar o detalhe" title="Fechar (Esc)">
          <X className="size-5" />
        </button>
      </header>

      <div className="grid gap-6 px-6 pt-5 pb-8">
        {estado && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="flex items-center gap-2 text-apoio">
              <span aria-hidden className="flex">
                <Ponto estado={estado} />
              </span>
              {ROTULO_DO_ESTADO[estado]}
            </p>
            {endereco && (
              <button className="botao pequeno" onClick={() => api.abrirUrl(endereco).catch(avisarErro)} title="Abrir no navegador">
                <ExternalLink className="size-3.5" /> {endereco}
              </button>
            )}
          </div>
        )}

        {referencia?.appId && (
          <button
            className="botao-2 pequeno justify-self-start [&>svg]:size-3.5"
            onClick={() => abrirArquitetura({ tipo: 'app', id: referencia.appId! })}
          >
            <ArrowUpRight /> Abrir o mapa de {referencia.repositorio}
          </button>
        )}

        {componente.descricao && (
          <p className="text-apoio" data-selecionavel>
            {componente.descricao}
          </p>
        )}

        {componente.tecnologias && componente.tecnologias.length > 0 && (
          <Parte titulo="Tecnologias">
            <ul className="flex flex-wrap gap-1.5">
              {componente.tecnologias.map((t) => (
                <li key={t} className="rounded-full border border-linha px-2.5 text-legenda leading-6 text-texto-2">
                  {t}
                </li>
              ))}
            </ul>
          </Parte>
        )}

        {componente.pastas && componente.pastas.length > 0 && (
          <Parte titulo="Pastas">
            <ul className="-mx-2 grid">
              {componente.pastas.map((caminho) => {
                const completo = caminhoNaPasta(pasta, caminho)
                return (
                  <li key={caminho}>
                    {completo ? (
                      <button className={`${LINHA} group`} onClick={() => api.abrirVscode(completo).catch(avisarErro)} title={`Abrir ${completo} no VS Code`}>
                        <Code className="size-4 text-texto-3" />
                        <span className="min-w-0 flex-1 truncate font-mono text-codigo">{caminho}</span>
                        <span className="shrink-0 text-legenda text-texto-3 group-hover:text-texto-2">Abrir no VS Code</span>
                      </button>
                    ) : (
                      // O caminho que sairia da pasta do app (a unidade, a barra no começo, o `..`) só se lê.
                      <button
                        className={`${LINHA} cursor-not-allowed text-texto-3 hover:bg-transparent`}
                        disabled
                        title={`${caminho} fica fora da pasta do app: só abro no VS Code um caminho relativo a ela, sem a unidade, sem a barra no começo e sem ..`}
                      >
                        <Code className="size-4" />
                        <span className="min-w-0 flex-1 truncate font-mono text-codigo">{caminho}</span>
                        <span className="shrink-0 text-legenda">Fora da pasta do app</span>
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </Parte>
        )}

        {componente.url && (
          <Parte titulo="Endereço">
            <button
              className="botao-2 pequeno max-w-full [&>svg]:size-3.5"
              onClick={() => api.abrirUrl(componente.url!).catch(avisarErro)}
              title={`Abrir ${componente.url} no navegador`}
            >
              <ExternalLink /> <span className="truncate">{urlCurta(componente.url)}</span>
            </button>
          </Parte>
        )}

        {chama.length > 0 && (
          <Parte titulo="Chama">
            <Vizinhos lista={chama} escolher={escolher} />
          </Parte>
        )}
        {chamadoPor.length > 0 && (
          <Parte titulo="É chamado por">
            <Vizinhos lista={chamadoPor} escolher={escolher} />
          </Parte>
        )}

        {fluxos.length > 0 && (
          <Parte titulo="Fluxos">
            <ul className="-mx-2 grid text-apoio">
              {fluxos.map((f) => (
                <li key={f.chave}>
                  <button className={`${LINHA} group`} onClick={() => verFluxo(f.chave)} title="Ver o fluxo passo a passo no mapa">
                    <Play className="size-4 text-texto-3 group-hover:text-texto" />
                    <span className="min-w-0 flex-1 truncate">{f.nome}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Parte>
        )}
      </div>
    </aside>
  )
}

function Parte({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="secao mb-1.5">{titulo}</h4>
      {children}
    </section>
  )
}

/** Os cartões ligados pelas setas: clicar escolhe aquele cartão. O quadro de um app (a seta sem entrada) só se lê. */
function Vizinhos({ lista, escolher }: { lista: Vizinho[]; escolher(chave: string): void }) {
  return (
    <ul className="-mx-2 grid text-apoio">
      {lista.map((v) => {
        const conteudo = (
          <>
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-texto text-fundo">
              {createElement(iconeDe(v.icone), { className: 'size-3.5', strokeWidth: 2 })}
            </span>
            <span className="min-w-0 truncate">
              {v.nome}
              {v.app && <span className="text-texto-3"> · {v.app}</span>}
            </span>
          </>
        )
        return (
          <li key={v.chave}>
            {v.cartao ? (
              <button className={LINHA} onClick={() => escolher(v.chave)}>
                {conteudo}
              </button>
            ) : (
              <p className="flex items-center gap-2.5 px-2 py-1.5 text-texto-2">{conteudo}</p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * O foco da gaveta. O cartão escolhido pelo teclado (o Tab e o Enter) passa o foco para a gaveta, e fechá-la o
 * devolve ao cartão. Trocar de cartão por dentro dela (um nome em "Chama") mantém o foco nela: o botão clicado sai
 * da lista, e o foco que estava nela (ou caiu no body) volta para a gaveta. Outro cartão volta a rolagem para o começo.
 */
function useFocoDaGaveta(chave: string) {
  const gaveta = useRef<HTMLElement>(null)
  const ultima = useRef(chave)

  useLayoutEffect(() => {
    ultima.current = chave
    const elemento = gaveta.current
    if (!elemento) return
    elemento.scrollTop = 0
    const foco = document.activeElement
    const peloTeclado = foco?.matches('.react-flow__node-cartao:focus-visible') ?? false
    const deDentro = foco === null || foco === document.body || elemento.contains(foco)
    if (peloTeclado || deDentro) elemento.focus({ preventScroll: true })
  }, [chave])

  // Ao fechar (antes de a gaveta sair da página), o foco que estava nela volta ao cartão.
  useLayoutEffect(() => {
    const elemento = gaveta.current
    return () => {
      if (!elemento?.contains(document.activeElement)) return
      document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(ultima.current)}"]`)?.focus({ preventScroll: true })
    }
  }, [])

  return gaveta
}
