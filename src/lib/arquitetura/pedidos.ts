// Os pedidos que o vlauncher manda ao Claude Code para gerar, atualizar e corrigir o mapa.
export type PedidoAoClaude =
  | { tipo: 'gerar' }
  | { tipo: 'atualizar'; mudaram?: string[] }
  | { tipo: 'corrigir'; problemas: string[] }

// Os caracteres que o shell leria como sintaxe (o Rust também limpa); o `!`, que o cmd expande com o atraso das
// variáveis ligado.
const PROIBIDOS = /[;"&|<>^%!]/g

// Os problemas do conferir separam as frases com "; " e põem os ids entre aspas: o ";" entre frases vira vírgula, e
// as aspas que somem não deixam um espaço antes da vírgula ou do ponto ("cita relatorios, que").
const limpar = (texto: string) =>
  texto
    .replace(/;(?=\s)/g, ',')
    .replace(PROIBIDOS, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ (?=,|\.(?:\s|$))/g, '')
    .trim()

/** Quantos problemas o pedido "corrigir" leva, e até quantas letras cada um: o resto o Claude acha no --validar. */
const MAXIMO_DE_PROBLEMAS = 10
const MAXIMO_DO_PROBLEMA = 200

/**
 * Um problema do conferir no pedido "corrigir": até uns 200 caracteres, e o que veio do arquivo (os ids, os nomes,
 * que o conferir põe entre aspas duplas) marcado como citação, entre aspas simples. O texto do vlauncher não tem
 * `'`: a que vier do arquivo vira espaço, e a citação não fecha antes da hora. O `'` passa no Rust (pedido_seguro),
 * e o PowerShell o dobra dentro das aspas simples da linha.
 */
function problemaCitado(problema: string): string {
  let p = problema.replaceAll("'", ' ').trim()
  if (p.length > MAXIMO_DO_PROBLEMA) {
    p = p.slice(0, MAXIMO_DO_PROBLEMA).trimEnd()
    // A citação cortada no meio fecha antes das reticências.
    if ((p.match(/"/g)?.length ?? 0) % 2 === 1) p += '"'
    p += '...'
  }
  return p.replaceAll('"', "'")
}

/** Os problemas do pedido "corrigir": os 10 primeiros, citados, e "e mais N" no lugar do resto. */
function listaDeProblemas(problemas: string[]): string {
  const primeiros = problemas.slice(0, MAXIMO_DE_PROBLEMAS).map(problemaCitado)
  const resto = problemas.length - primeiros.length
  return [...primeiros, ...(resto > 0 ? [`e mais ${resto}`] : [])].join(' / ')
}

/** "a, b e c": a lista do jeito que se fala. */
export function listaComE(itens: string[]): string {
  if (itens.length <= 1) return itens.join('')
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`
}

export function textoDoPedido(pedido: PedidoAoClaude, vl: string | null): string {
  let texto: string
  if (pedido.tipo === 'gerar') {
    texto =
      'Crie o mapa da arquitetura deste projeto em docs/arquitetura.json, seguindo a skill vlauncher-arquitetura, e acrescente ao CLAUDE.md a linha que pede para mantê-lo em dia.'
  } else if (pedido.tipo === 'atualizar') {
    texto =
      'Confira o docs/arquitetura.json com o código, seguindo a skill vlauncher-arquitetura, e atualize o que mudou.'
    if (pedido.mudaram && pedido.mudaram.length > 0) {
      texto += ` Depois do mapa, mudaram: ${listaComE(pedido.mudaram.map(limpar))}.`
    }
  } else {
    const lista = listaDeProblemas(pedido.problemas)
    // O problema que já termina em ponto (o do núcleo, as reticências) não ganha outro.
    texto = `O docs/arquitetura.json tem estes problemas: ${lista}${lista.endsWith('.') ? '' : '.'} Corrija seguindo a skill vlauncher-arquitetura.`
  }
  if (vl) {
    texto += ` Se a skill não estiver disponível, instale com ${vl} instalar-skill e leia o SKILL.md dela.`
  }
  return limpar(texto)
}
