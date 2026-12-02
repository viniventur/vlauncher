import type { Componente, Fluxo, Ligacao, Mapa, Passo, Problema, Vivo, Zona } from './formato'
import { MAXIMO_DO_ROTULO, VERSAO_DO_MAPA, dentroDaPasta } from './formato'
import { ICONES } from './icones'

export interface Conferido {
  mapa: Mapa | null
  problemas: Problema[]
}

type Solto = Record<string, unknown>

const ehObjeto = (v: unknown): v is Solto => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)
const inteiro = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

// A linha e a coluna do erro do JSON.parse. O Node traz "(line N column M)"; o WebView2 pode trazer só
// "position N", e aí a gente conta no texto. Sem nenhum dos dois, não há posição.
export function posicaoPelaMensagem(fonte: string, mensagem: string): { linha: number; coluna: number } | null {
  const lc = /line (\d+) column (\d+)/.exec(mensagem)
  if (lc) return { linha: Number(lc[1]), coluna: Number(lc[2]) }
  const pos = /position (\d+)/.exec(mensagem)
  if (!pos) return null
  const antes = fonte.slice(0, Number(pos[1]))
  const linhas = antes.split('\n')
  return { linha: linhas.length, coluna: (linhas[linhas.length - 1]?.length ?? 0) + 1 }
}

// Só os campos de texto que vieram como texto entram.
function textoOpcional<T extends object>(origem: Solto, destino: T, campos: (keyof T & string)[]) {
  for (const campo of campos) {
    const v = texto(origem[campo])
    if (v !== undefined) (destino as Solto)[campo] = v
  }
}

// A porta inválida (em texto, fracionária, fora de 1 a 65535) fica de fora, com o aviso de quem chama.
function lerVivo(v: unknown, portaInvalida: () => void): Vivo | undefined {
  if (!ehObjeto(v)) return undefined
  const vivo: Vivo = {}
  const servico = texto(v.servico)
  if (servico !== undefined) vivo.servico = servico
  if (v.porta !== undefined) {
    if (inteiro(v.porta) && v.porta >= 1 && v.porta <= 65535) vivo.porta = v.porta
    else portaInvalida()
  }
  return Object.keys(vivo).length > 0 ? vivo : undefined
}

export function lerMapa(fonte: string): Conferido {
  const problemas: Problema[] = []
  const erro = (t: string) => problemas.push({ tipo: 'erro', texto: t })
  const aviso = (t: string) => problemas.push({ tipo: 'aviso', texto: t })
  const naoELista = (campo: string, de = '') => aviso(`O campo "${campo}"${de} não é uma lista; ele foi ignorado`)
  // Uma lista do mapa: sem o campo, vazia; com outra coisa no lugar (um objeto, um texto), vazia e com o aviso.
  const lista = (v: unknown, campo: string): unknown[] => {
    if (Array.isArray(v)) return v
    if (v !== undefined) naoELista(campo)
    return []
  }
  // As tecnologias e as pastas: só os itens de texto. Sem o campo, nenhuma; com outra coisa no lugar, nenhuma e o aviso.
  const textosDoComponente = (c: Solto, campo: 'tecnologias' | 'pastas', id: string): string[] | undefined => {
    const v = c[campo]
    if (v === undefined) return undefined
    if (!Array.isArray(v)) {
      naoELista(campo, ` do componente "${id}"`)
      return undefined
    }
    return v.filter((x): x is string => typeof x === 'string')
  }

  let bruto: unknown
  try {
    bruto = JSON.parse(fonte)
  } catch (e) {
    const pos = posicaoPelaMensagem(fonte, e instanceof Error ? e.message : String(e))
    erro(pos ? `O JSON não abre (linha ${pos.linha}, coluna ${pos.coluna})` : 'O JSON não abre')
    return { mapa: null, problemas }
  }
  if (!ehObjeto(bruto)) {
    erro('O arquivo precisa ser um objeto JSON')
    return { mapa: null, problemas }
  }

  let versao = 1
  if (typeof bruto.versao !== 'number' || !Number.isFinite(bruto.versao)) {
    erro('A versão do mapa falta ou não é um número')
  } else if (!Number.isInteger(bruto.versao) || bruto.versao < 1) {
    erro(`A versão do mapa é um número inteiro a partir de 1, e veio ${bruto.versao}`)
  } else if (bruto.versao > VERSAO_DO_MAPA) {
    erro(`Este mapa é de um vlauncher mais novo (versão ${bruto.versao})`)
    versao = bruto.versao
  } else {
    versao = bruto.versao
  }

  // Zonas
  const zonas: Zona[] = []
  const idsDeZonas = new Set<string>()
  for (const z of lista(bruto.zonas, 'zonas')) {
    const id = ehObjeto(z) ? texto(z.id) : undefined
    const nome = ehObjeto(z) ? texto(z.nome) : undefined
    if (!ehObjeto(z) || !id || nome === undefined) {
      aviso('Uma zona sem id ou sem nome ficou de fora')
      continue
    }
    if (idsDeZonas.has(id)) {
      aviso(`A zona "${id}" está repetida; vale a primeira`)
      continue
    }
    idsDeZonas.add(id)
    const zona: Zona = { id, nome }
    textoOpcional(z, zona, ['icone'])
    if (zona.icone !== undefined && !Object.hasOwn(ICONES, zona.icone)) {
      aviso(`A zona "${id}" usa o ícone "${zona.icone}", que não está na lista; vai para a caixa`)
    }
    zonas.push(zona)
  }

  // Componentes
  const componentes: Componente[] = []
  const idsDeComponentes = new Set<string>()
  // A única lista obrigatória: sem ela, não há o que desenhar.
  if (!Array.isArray(bruto.componentes)) {
    erro(bruto.componentes === undefined ? 'Falta o campo "componentes", a lista dos componentes' : 'O campo "componentes" não é uma lista')
  }
  for (const c of Array.isArray(bruto.componentes) ? bruto.componentes : []) {
    const id = ehObjeto(c) ? texto(c.id) : undefined
    const nome = ehObjeto(c) ? texto(c.nome) : undefined
    if (!ehObjeto(c) || !id || nome === undefined) {
      erro(`Um componente sem id ou sem nome ficou de fora${id ? ` ("${id}")` : ''}`)
      continue
    }
    if (idsDeComponentes.has(id)) {
      erro(`O componente "${id}" está repetido; vale o primeiro`)
      continue
    }
    idsDeComponentes.add(id)
    const comp: Componente = { id, nome }
    textoOpcional(c, comp, ['papel', 'icone', 'descricao', 'url', 'repositorio'])
    for (const campo of ['coluna', 'linha'] as const) {
      if (c[campo] === undefined) continue
      if (inteiro(c[campo]) && c[campo] >= 0) comp[campo] = c[campo]
      else aviso(`O componente "${id}" tem ${campo} inválida; ela foi ignorada`)
    }
    // Só uma das duas (e válida; a inválida já tem o aviso acima): a grade o põe como um cartão sem nenhuma.
    const [soUma, ...outras] = (['coluna', 'linha'] as const).filter((campo) => c[campo] !== undefined)
    if (soUma !== undefined && outras.length === 0 && comp[soUma] !== undefined) {
      const falta = soUma === 'coluna' ? 'linha' : 'coluna'
      aviso(`O componente "${id}" tem a ${soUma} sem a ${falta}; ele foi posto como um cartão sem as duas`)
    }
    const zona = texto(c.zona)
    if (zona !== undefined) {
      if (idsDeZonas.has(zona)) comp.zona = zona
      else aviso(`O componente "${id}" cita a zona "${zona}", que não existe; ele ficou solto`)
    }
    if (comp.icone !== undefined && !Object.hasOwn(ICONES, comp.icone)) {
      aviso(`O componente "${id}" usa o ícone "${comp.icone}", que não está na lista; vai para a caixa`)
    }
    const tecnologias = textosDoComponente(c, 'tecnologias', id)
    if (tecnologias) comp.tecnologias = tecnologias
    const pastas = textosDoComponente(c, 'pastas', id)
    if (pastas) comp.pastas = pastas
    for (const pasta of pastas ?? []) {
      if (!dentroDaPasta(pasta)) aviso(`O componente "${id}" tem a pasta "${pasta}", fora da pasta do app; ela não abre no VS Code`)
    }
    const vivo = lerVivo(c.vivo, () => aviso(`O componente "${id}" tem a porta do vivo inválida (um número de 1 a 65535, sem aspas); ela foi ignorada`))
    if (vivo) comp.vivo = vivo
    componentes.push(comp)
  }

  // Ligações
  const ligacoes: Ligacao[] = []
  for (const l of lista(bruto.ligacoes, 'ligacoes')) {
    const de = ehObjeto(l) ? texto(l.de) : undefined
    const para = ehObjeto(l) ? texto(l.para) : undefined
    if (!ehObjeto(l) || de === undefined || para === undefined) {
      erro('Uma ligação sem "de" ou sem "para" ficou de fora')
      continue
    }
    const faltando = [de, para].find((x) => !idsDeComponentes.has(x))
    if (faltando !== undefined) {
      erro(`A ligação de "${de}" para "${para}" cita "${faltando}", que não existe; ela ficou de fora`)
      continue
    }
    if (de === para) {
      aviso(`A ligação de "${de}" para ele mesmo ficou de fora`)
      continue
    }
    const lig: Ligacao = { de, para }
    textoOpcional(l, lig, ['rotulo'])
    // O rótulo longo fica, mas a pílula corta o que passa de duas linhas.
    if (lig.rotulo !== undefined && [...lig.rotulo].length > MAXIMO_DO_ROTULO) {
      aviso(`O rótulo "${lig.rotulo}" da ligação de "${de}" para "${para}" é longo: até ${MAXIMO_DO_ROTULO} caracteres cabem no vão entre as colunas`)
    }
    if (l.tracejada === true) lig.tracejada = true
    ligacoes.push(lig)
  }

  // Fluxos
  const fluxos: Fluxo[] = []
  const idsDeFluxos = new Set<string>()
  for (const f of lista(bruto.fluxos, 'fluxos')) {
    const id = ehObjeto(f) ? texto(f.id) : undefined
    const nome = ehObjeto(f) ? texto(f.nome) : undefined
    if (!ehObjeto(f) || !id || nome === undefined) {
      aviso('Um fluxo sem id ou sem nome ficou de fora')
      continue
    }
    if (idsDeFluxos.has(id)) {
      aviso(`O fluxo "${id}" está repetido; vale o primeiro`)
      continue
    }
    idsDeFluxos.add(id)
    if (f.passos !== undefined && !Array.isArray(f.passos)) {
      aviso(`O campo "passos" do fluxo "${id}" não é uma lista; o fluxo ficou de fora`)
      continue
    }
    const passos: Passo[] = []
    for (const p of f.passos ?? []) {
      const em = ehObjeto(p) ? texto(p.em) : undefined
      if (!ehObjeto(p) || em === undefined || !idsDeComponentes.has(em)) {
        erro(`Um passo do fluxo "${id}" cita ${em === undefined ? 'nenhum componente' : `"${em}"`}, que não existe; ele ficou de fora`)
        continue
      }
      const passo: Passo = { em, texto: texto(p.texto) ?? '' }
      const segue = texto(p.segue)
      if (segue !== undefined) passo.segue = segue
      passos.push(passo)
    }
    if (passos.length === 0) {
      aviso(`O fluxo "${id}" não tem nenhum passo que valha; ele ficou de fora`)
      continue
    }
    fluxos.push({ id, nome, passos })
  }

  const mapa: Mapa = { versao, zonas, componentes, ligacoes, fluxos }
  textoOpcional(bruto, mapa, ['nome', 'resumo', 'conferido'])
  const entrada = texto(bruto.entrada)
  if (entrada !== undefined) {
    if (idsDeComponentes.has(entrada)) mapa.entrada = entrada
    else aviso(`A entrada "${entrada}" não existe; ela foi ignorada`)
  }

  return { mapa, problemas }
}
