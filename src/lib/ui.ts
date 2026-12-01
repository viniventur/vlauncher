// O que está aberto na tela: o painel de um app ou de um subgrupo, o monitor, um diálogo, a busca, o mapa da
// arquitetura.

import { create } from 'zustand'

/** De quem é o mapa da arquitetura aberto: de um app, ou de um subgrupo (os mapas dos apps dele juntos). */
export type AlvoDaArquitetura = {
  tipo: 'app' | 'subgrupo'
  id: string
  /**
   * A pasta e o local de cada app (pelo id) quando o `vl arquitetura` veio de uma worktree. O canvas usa isso
   * no lugar de `pastaDoApp`/`localDoApp`.
   */
  pastas?: Record<string, { pasta: string; local: string }>
  /** A chave do cartão escolhido ao abrir, com a gaveta aberta nele (o `?cartao=` do modo de exemplo). */
  cartao?: string
  /** O fluxo aberto ao abrir, pausado no passo (a partir de 0): o `?fluxo=&passo=` do modo de exemplo. */
  fluxo?: { chave: string; passo: number }
}

export type Dialogo =
  | { tipo: 'grupo'; id?: string; pasta?: string; depoisImportar?: boolean }
  | { tipo: 'app'; id?: string; grupoId?: string; pasta?: string }
  | { tipo: 'importar'; grupoId: string }
  | { tipo: 'contas' }
  | { tipo: 'subgrupo'; id?: string; grupoId?: string }

interface EstadoUi {
  appAberto: string | null
  /** O painel de um subgrupo. Divide o lado direito com o painel do app e o monitor (um de cada vez). */
  subgrupoAberto: string | null
  /** O monitor (a CPU e a memória do que está rodando). */
  monitorAberto: boolean
  dialogo: Dialogo | null
  buscaAberta: boolean
  /** A aba de execução escolhida em cada app (e em cada subgrupo, pelo id dele). */
  abaDoApp: Record<string, string>
  /** Arrastando um app: a prancha (app ou subgrupo) com que ele junta se for solto agora. */
  juntarCom: string | null
  /**
   * O canvas da arquitetura, por cima da galeria e dos painéis (abrir não os fecha: fechar volta a eles). Abrir um
   * painel ou o monitor com ele aberto (pela busca, pelo vl) fecha o canvas.
   */
  arquitetura: AlvoDaArquitetura | null
  abrirApp(id: string | null): void
  abrirSubgrupo(id: string | null): void
  abrirMonitor(aberto: boolean): void
  abrirDialogo(d: Dialogo | null): void
  abrirBusca(aberta: boolean): void
  escolherAba(appId: string, execucaoId: string): void
  marcarJuntar(id: string | null): void
  abrirArquitetura(alvo: AlvoDaArquitetura | null): void
}

export const useUi = create<EstadoUi>()((set) => ({
  appAberto: null,
  subgrupoAberto: null,
  monitorAberto: false,
  dialogo: null,
  buscaAberta: false,
  abaDoApp: {},
  juntarCom: null,
  arquitetura: null,
  abrirApp: (appAberto) =>
    set(appAberto ? { appAberto, subgrupoAberto: null, monitorAberto: false, arquitetura: null } : { appAberto }),
  abrirSubgrupo: (subgrupoAberto) =>
    set(subgrupoAberto ? { subgrupoAberto, appAberto: null, monitorAberto: false, arquitetura: null } : { subgrupoAberto }),
  abrirMonitor: (monitorAberto) =>
    set(monitorAberto ? { monitorAberto, appAberto: null, subgrupoAberto: null, arquitetura: null } : { monitorAberto }),
  abrirDialogo: (dialogo) => set({ dialogo }),
  abrirBusca: (buscaAberta) => set({ buscaAberta }),
  escolherAba: (appId, execucaoId) => set((s) => ({ abaDoApp: { ...s.abaDoApp, [appId]: execucaoId } })),
  marcarJuntar: (juntarCom) => set({ juntarCom }),
  abrirArquitetura: (arquitetura) => set({ arquitetura }),
}))

/**
 * Algo por cima dos painéis e do monitor: um diálogo, a busca ou o canvas da arquitetura. Enquanto isso, o Esc é
 * de quem está por cima.
 */
export const algoPorCima = (s: Pick<EstadoUi, 'dialogo' | 'buscaAberta' | 'arquitetura'>) =>
  s.dialogo !== null || s.buscaAberta || s.arquitetura !== null
