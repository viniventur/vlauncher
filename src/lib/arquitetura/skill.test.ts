import { describe, expect, it } from 'vitest'
import skill from '../../../claude-code/vlauncher-arquitetura/SKILL.md?raw'
import { ICONES } from './icones'

// A skill que ensina o Claude Code a desenhar o mapa traz a mesma lista de ícones que o canvas conhece: um
// nome que só a skill tivesse viraria a caixa no desenho, e um que só o canvas tivesse nunca seria usado.
describe('a skill vlauncher-arquitetura', () => {
  it('lista os mesmos ícones do canvas', () => {
    const texto = skill.replace(/\r\n/g, '\n')
    const inicio = texto.indexOf('\n## Os ícones\n')
    expect(inicio, 'a seção "## Os ícones" da skill').toBeGreaterThan(-1)
    const fim = texto.indexOf('\n## ', inicio + 1)
    const secao = texto.slice(inicio, fim === -1 ? undefined : fim)
    const nomes = [...secao.matchAll(/`([^`]+)`/g)].map((m) => m[1]!)
    expect([...new Set(nomes)].sort()).toEqual(Object.keys(ICONES).sort())
  })
})
