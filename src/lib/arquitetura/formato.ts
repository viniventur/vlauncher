// O formato do docs/arquitetura.json, que o Claude Code escreve e o vlauncher só lê.
export const VERSAO_DO_MAPA = 1
export const ARQUIVO_DO_MAPA = 'docs/arquitetura.json'
/** O rótulo mais longo que cabe na pílula da seta, em duas linhas no vão entre as colunas; o maior ganha o aviso. */
export const MAXIMO_DO_ROTULO = 24

export interface Zona {
  id: string
  nome: string
  icone?: string
}

export interface Vivo {
  servico?: string
  porta?: number
}

export interface Componente {
  id: string
  nome: string
  papel?: string
  icone?: string
  zona?: string
  coluna?: number
  linha?: number
  descricao?: string
  tecnologias?: string[]
  pastas?: string[]
  url?: string
  vivo?: Vivo
  repositorio?: string
}

export interface Ligacao {
  de: string
  para: string
  rotulo?: string
  tracejada?: boolean
}

export interface Passo {
  em: string
  texto: string
  segue?: string
}

export interface Fluxo {
  id: string
  nome: string
  passos: Passo[]
}

export interface Mapa {
  versao: number
  nome?: string
  resumo?: string
  conferido?: string
  entrada?: string
  zonas: Zona[]
  componentes: Componente[]
  ligacoes: Ligacao[]
  fluxos: Fluxo[]
}

export interface Problema {
  tipo: 'erro' | 'aviso'
  texto: string
  /** No mapa juntado de um subgrupo, o app cujo mapa precisa mudar (o texto leva o nome dele na frente). */
  appId?: string
}

export const temErro = (problemas: Problema[]) => problemas.some((p) => p.tipo === 'erro')

/**
 * Se um caminho das `pastas` fica dentro da pasta do app: relativo, sem a unidade (`C:`, e nenhum `:`), sem `\` ou
 * `/` no começo e sem subir de pasta (`..`, e o `...` ou o `.. ` que o Windows também lê assim). Só ele abre no VS
 * Code: o mapa vem do repositório, que pode ser de outra pessoa.
 */
export function dentroDaPasta(caminho: string): boolean {
  const c = caminho.trim()
  if (c.includes(':') || /^[\\/]/.test(c)) return false
  return !c.split(/[\\/]/).some((trecho) => /^[. ]+$/.test(trecho) && trecho.replaceAll(' ', '').length > 1)
}
