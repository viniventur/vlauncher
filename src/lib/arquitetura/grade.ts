import type { Componente, Mapa, Problema, Zona } from './formato'

// A grade do canvas: onde fica cada cartão, a caixa de cada zona e de que lado sai cada seta.
export const CARTAO = { largura: 260, altura: 96 }
export const VAO = { x: 96, y: 64 }
export const FOLGA_DA_ZONA = 24
export const PASSO = { x: CARTAO.largura + VAO.x, y: CARTAO.altura + VAO.y }

export interface Celula {
  coluna: number
  linha: number
}
export interface Posicionado {
  componente: Componente
  coluna: number
  linha: number
  x: number
  y: number
}
export interface CaixaDeZona {
  zona: Zona
  x: number
  y: number
  largura: number
  altura: number
}
export interface Layout {
  componentes: Posicionado[]
  zonas: CaixaDeZona[]
  problemas: Problema[]
}

interface Retangulo {
  colunaMin: number
  colunaMax: number
  linhaMin: number
  linhaMax: number
}

const chave = (coluna: number, linha: number) => `${coluna},${linha}`
const aviso = (texto: string): Problema => ({ tipo: 'aviso', texto })

const dentro = (r: Retangulo, c: Celula) =>
  c.coluna >= r.colunaMin && c.coluna <= r.colunaMax && c.linha >= r.linhaMin && c.linha <= r.linhaMax
const seCruzam = (a: Retangulo, b: Retangulo) =>
  a.colunaMin <= b.colunaMax && b.colunaMin <= a.colunaMax && a.linhaMin <= b.linhaMax && b.linhaMin <= a.linhaMax

export function posicionar(mapa: Mapa): Layout {
  const problemas: Problema[] = []
  const celulas = new Map<string, Celula>()
  const ocupadas = new Map<string, Componente>()
  const pendentes: Componente[] = []

  const colocar = (componente: Componente, coluna: number, linha: number) => {
    celulas.set(componente.id, { coluna, linha })
    ocupadas.set(chave(coluna, linha), componente)
  }

  // Primeiro, quem já tem célula, na ordem do arquivo.
  for (const c of mapa.componentes) {
    if (c.coluna === undefined || c.linha === undefined) {
      pendentes.push(c)
      continue
    }
    const dono = ocupadas.get(chave(c.coluna, c.linha))
    if (dono) {
      problemas.push(aviso(`"${dono.id}" e "${c.id}" estão na mesma célula (${c.coluna}, ${c.linha})`))
      pendentes.push(c)
    } else {
      colocar(c, c.coluna, c.linha)
    }
  }

  const ultimaColuna = () => Math.max(-1, ...[...celulas.values()].map((x) => x.coluna))
  const descerAteLivre = (coluna: number, linha: number) => {
    while (ocupadas.has(chave(coluna, linha))) linha++
    return linha
  }

  // Os soltos pendentes formam um grupo, numa coluna que só se escolhe quando o primeiro chega.
  let colunaDosSoltos: number | null = null
  for (const c of pendentes) {
    const daZona = c.zona ? mapa.componentes.filter((o) => o.zona === c.zona && celulas.has(o.id)) : []
    if (daZona.length > 0) {
      const posicoes = daZona.map((o) => celulas.get(o.id)!)
      const coluna = Math.min(...posicoes.map((p) => p.coluna))
      const linha = Math.max(...posicoes.map((p) => p.linha)) + 1
      colocar(c, coluna, descerAteLivre(coluna, linha))
    } else if (c.zona) {
      const coluna = ultimaColuna() + 1
      colocar(c, coluna, 0)
    } else {
      colunaDosSoltos ??= ultimaColuna() + 1
      colocar(c, colunaDosSoltos, descerAteLivre(colunaDosSoltos, 0))
    }
  }

  const componentes: Posicionado[] = mapa.componentes.map((componente) => {
    const { coluna, linha } = celulas.get(componente.id)!
    return { componente, coluna, linha, x: coluna * PASSO.x, y: linha * PASSO.y }
  })

  // O retângulo de células de cada zona que tem cartão.
  const retangulos: { zona: Zona; r: Retangulo }[] = []
  for (const zona of mapa.zonas) {
    const doGrupo = componentes.filter((p) => p.componente.zona === zona.id)
    if (doGrupo.length === 0) continue
    const colunas = doGrupo.map((p) => p.coluna)
    const linhas = doGrupo.map((p) => p.linha)
    retangulos.push({
      zona,
      r: {
        colunaMin: Math.min(...colunas),
        colunaMax: Math.max(...colunas),
        linhaMin: Math.min(...linhas),
        linhaMax: Math.max(...linhas),
      },
    })
  }

  const zonas: CaixaDeZona[] = retangulos.map(({ zona, r }) => ({
    zona,
    x: r.colunaMin * PASSO.x - FOLGA_DA_ZONA,
    y: r.linhaMin * PASSO.y - FOLGA_DA_ZONA,
    largura: (r.colunaMax - r.colunaMin) * PASSO.x + CARTAO.largura + 2 * FOLGA_DA_ZONA,
    altura: (r.linhaMax - r.linhaMin) * PASSO.y + CARTAO.altura + 2 * FOLGA_DA_ZONA,
  }))

  for (let i = 0; i < retangulos.length; i++) {
    for (let j = i + 1; j < retangulos.length; j++) {
      if (seCruzam(retangulos[i]!.r, retangulos[j]!.r)) {
        problemas.push(aviso(`As zonas "${retangulos[i]!.zona.id}" e "${retangulos[j]!.zona.id}" se sobrepõem`))
      }
    }
  }

  for (const p of componentes) {
    for (const { zona, r } of retangulos) {
      if (p.componente.zona !== zona.id && dentro(r, p)) {
        problemas.push(aviso(`"${p.componente.id}" fica dentro da zona "${zona.id}", mas não é dela`))
      }
    }
  }

  return { componentes, zonas, problemas }
}

export type Lado = 'top' | 'right' | 'bottom' | 'left'

// Centros no mesmo x: a seta desce ou sobe; senão, sai pelo lado do alvo.
export function lados(
  de: { x: number; y: number },
  para: { x: number; y: number },
): { saida: Lado; entrada: Lado } {
  if (de.x === para.x) {
    return para.y >= de.y ? { saida: 'bottom', entrada: 'top' } : { saida: 'top', entrada: 'bottom' }
  }
  return para.x > de.x ? { saida: 'right', entrada: 'left' } : { saida: 'left', entrada: 'right' }
}
