import { describe, expect, it } from 'vitest'
import { textoDoPedido } from './pedidos'

const VL = 'C:/ferramentas/vl.exe'
const FIM = `Se a skill não estiver disponível, instale com ${VL} instalar-skill e leia o SKILL.md dela.`
const PROIBIDOS = /[;"&|<>^%!]/

describe('textoDoPedido', () => {
  it('gerar', () => {
    const t = textoDoPedido({ tipo: 'gerar' }, null)
    expect(t).toBe(
      'Crie o mapa da arquitetura deste projeto em docs/arquitetura.json, seguindo a skill vlauncher-arquitetura, e acrescente ao CLAUDE.md a linha que pede para mantê-lo em dia.',
    )
  })
  it('gerar com o vl', () => {
    expect(textoDoPedido({ tipo: 'gerar' }, VL)).toMatch(/dia\. Se a skill não estiver.*$/)
    expect(textoDoPedido({ tipo: 'gerar' }, VL).endsWith(FIM)).toBe(true)
  })
  it('atualizar sem e com os arquivos que mudaram', () => {
    expect(textoDoPedido({ tipo: 'atualizar' }, null)).toBe(
      'Confira o docs/arquitetura.json com o código, seguindo a skill vlauncher-arquitetura, e atualize o que mudou.',
    )
    expect(textoDoPedido({ tipo: 'atualizar', mudaram: [] }, null)).not.toContain('mudaram:')
    expect(textoDoPedido({ tipo: 'atualizar', mudaram: ['Dockerfile'] }, null)).toBe(
      'Confira o docs/arquitetura.json com o código, seguindo a skill vlauncher-arquitetura, e atualize o que mudou. Depois do mapa, mudaram: Dockerfile.',
    )
    expect(
      textoDoPedido({ tipo: 'atualizar', mudaram: ['a.yml', 'b.tf', 'c.toml'] }, VL),
    ).toBe(
      `Confira o docs/arquitetura.json com o código, seguindo a skill vlauncher-arquitetura, e atualize o que mudou. Depois do mapa, mudaram: a.yml, b.tf e c.toml. ${FIM}`,
    )
  })
  it('corrigir junta os problemas com " / "', () => {
    expect(textoDoPedido({ tipo: 'corrigir', problemas: ['um erro', 'outro erro'] }, null)).toBe(
      'O docs/arquitetura.json tem estes problemas: um erro / outro erro. Corrija seguindo a skill vlauncher-arquitetura.',
    )
    expect(textoDoPedido({ tipo: 'corrigir', problemas: ['x'] }, VL).endsWith(FIM)).toBe(true)
  })
  it('sem os caracteres proibidos nem espaços repetidos', () => {
    const t = textoDoPedido(
      { tipo: 'corrigir', problemas: ['campo "nome"; falta & erro | <x> ^ 100%!', 'outro!'] },
      null,
    )
    expect(t).not.toMatch(PROIBIDOS)
    expect(t).not.toMatch(/ {2}/)
    const a = textoDoPedido({ tipo: 'atualizar', mudaram: ['a;b&c.yml', 'ola!mundo.tf'] }, null)
    expect(a).not.toMatch(PROIBIDOS)
    expect(a).toContain('a b c.yml')
    expect(a).toContain('ola mundo.tf')
  })
  it('os problemas do conferir ficam legíveis: o "; " vira vírgula, e as aspas não deixam espaço antes dela', () => {
    expect(
      textoDoPedido(
        { tipo: 'corrigir', problemas: ['A ligação de "api" para "relatorios" cita "relatorios", que não existe; ela ficou de fora'] },
        null,
      ),
    ).toBe(
      'O docs/arquitetura.json tem estes problemas: A ligação de api para relatorios cita relatorios, que não existe, ela ficou de fora. Corrija seguindo a skill vlauncher-arquitetura.',
    )
    expect(textoDoPedido({ tipo: 'corrigir', problemas: ['O componente "web" está repetido; vale o primeiro'] }, null)).toContain(
      'O componente web está repetido, vale o primeiro.',
    )
    // O ponto do começo de um nome de arquivo fica com o espaço antes dele.
    expect(textoDoPedido({ tipo: 'atualizar', mudaram: ['.env.example'] }, null)).toContain('mudaram: .env.example.')
  })
})
