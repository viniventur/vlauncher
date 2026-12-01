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
    texto = `O docs/arquitetura.json tem estes problemas: ${pedido.problemas.map(limpar).join(' / ')}. Corrija seguindo a skill vlauncher-arquitetura.`
  }
  if (vl) {
    texto += ` Se a skill não estiver disponível, instale com ${vl} instalar-skill e leia o SKILL.md dela.`
  }
  return limpar(texto)
}
