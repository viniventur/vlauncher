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
  it('os problemas do conferir ficam legíveis: o "; " vira vírgula, e o que veio do arquivo fica entre aspas simples', () => {
    expect(
      textoDoPedido(
        { tipo: 'corrigir', problemas: ['A ligação de "api" para "relatorios" cita "relatorios", que não existe; ela ficou de fora'] },
        null,
      ),
    ).toBe(
      "O docs/arquitetura.json tem estes problemas: A ligação de 'api' para 'relatorios' cita 'relatorios', que não existe, ela ficou de fora. Corrija seguindo a skill vlauncher-arquitetura.",
    )
    expect(textoDoPedido({ tipo: 'corrigir', problemas: ['O componente "web" está repetido; vale o primeiro'] }, null)).toContain(
      "O componente 'web' está repetido, vale o primeiro.",
    )
    // O ponto do começo de um nome de arquivo fica com o espaço antes dele.
    expect(textoDoPedido({ tipo: 'atualizar', mudaram: ['.env.example'] }, null)).toContain('mudaram: .env.example.')
  })

  it('corrigir leva os 10 primeiros problemas e "e mais N"', () => {
    const problemas = Array.from({ length: 13 }, (_, i) => `O componente "c${i + 1}" está repetido; vale o primeiro`)
    const t = textoDoPedido({ tipo: 'corrigir', problemas }, null)
    expect(t).toContain("'c10' está repetido, vale o primeiro / e mais 3. Corrija")
    expect(t).not.toContain("'c11'")
    expect(t.split(' / ')).toHaveLength(11)
    // Com 10, nada a mais.
    expect(textoDoPedido({ tipo: 'corrigir', problemas: problemas.slice(0, 10) }, null)).not.toContain('e mais')
  })

  it('corrigir encurta cada problema a uns 200 caracteres, e a citação cortada fecha', () => {
    const longo = `O componente "${'x'.repeat(300)}" está repetido; vale o primeiro`
    const t = textoDoPedido({ tipo: 'corrigir', problemas: [longo, 'outro erro'] }, null)
    const [primeiro] = t.replace('O docs/arquitetura.json tem estes problemas: ', '').split(' / ')
    expect(primeiro).toBe(`O componente '${'x'.repeat(200 - "O componente '".length)}'...`)
    expect(primeiro!.length).toBeLessThanOrEqual(204)
    // O último problema cortado já termina em ponto: sem um segundo.
    expect(textoDoPedido({ tipo: 'corrigir', problemas: ['a'.repeat(250)] }, null)).toBe(
      `O docs/arquitetura.json tem estes problemas: ${'a'.repeat(200)}... Corrija seguindo a skill vlauncher-arquitetura.`,
    )
    expect(textoDoPedido({ tipo: 'corrigir', problemas: ['O docs/arquitetura.json passa de 1 MB.'] }, null)).toBe(
      'O docs/arquitetura.json tem estes problemas: O docs/arquitetura.json passa de 1 MB. Corrija seguindo a skill vlauncher-arquitetura.',
    )
  })

  it("corrigir: a aspa simples que vem do arquivo não fecha a citação", () => {
    expect(textoDoPedido({ tipo: 'corrigir', problemas: [`A zona "d'água" está repetida; vale a primeira`] }, null)).toContain(
      "A zona 'd água' está repetida, vale a primeira.",
    )
    // Um id hostil: nada que o shell leia, e as aspas simples, que o Rust deixa passar, ficam em pares.
    const hostil = textoDoPedido({ tipo: 'corrigir', problemas: [`O componente "x' & calc & '%COMSPEC%" está repetido; vale o primeiro`] }, VL)
    expect(hostil).not.toMatch(PROIBIDOS)
    expect(hostil).toContain("O componente 'x calc COMSPEC ' está repetido")
    expect((hostil.match(/'/g) ?? []).length % 2).toBe(0)
  })
})
