// Um docs/arquitetura.json de um repositório de fora, feito para escapar: `&`, `"`, `%` e `..` nas pastas e nos ids.
// Nada roda: o teste confere o que a gaveta mandaria ao "Abrir no VS Code" e o pedido "corrigir" ao Claude Code (o
// Rust confere o resto, em sistema.rs).

import { describe, expect, it } from 'vitest'
import { lerMapa } from '../../lib/arquitetura/conferir'
import { desenhar } from '../../lib/arquitetura/desenho'
import { textoDoPedido } from '../../lib/arquitetura/pedidos'
import { caminhoNaPasta } from './cartoes'

const PASTA = 'D:\\projetos\\terceiros\\loja'

const HOSTIL = JSON.stringify({
  versao: 1,
  componentes: [
    {
      id: 'api&calc',
      nome: 'API',
      coluna: 0,
      linha: 0,
      pastas: ['src&calc', 'x" & calc & "', '%COMSPEC%', 'src/..', '..\\..\\Windows\\System32', 'C:\\Windows', '/etc', 'a|b^c<d>e', '!PATH!'],
    },
    { id: 'x" & calc & "', nome: 'Banco', coluna: 1, linha: 0, pastas: ['banco'] },
    { id: '%COMSPEC%', nome: 'Fila', coluna: 2, linha: 0 },
    { id: '..', nome: 'Pai', coluna: 3, linha: 0, pastas: ['.'] },
  ],
  ligacoes: [
    { de: 'api&calc', para: 'x" & calc & "' },
    { de: 'api&calc', para: '%COMSPEC%' },
  ],
  fluxos: [{ id: '..', nome: 'Pedido', passos: [{ em: 'api&calc', texto: 'x' }, { em: '..', texto: 'y' }] }],
})

describe('um mapa hostil', () => {
  const { mapa, problemas } = lerMapa(HOSTIL)
  const desenho = desenhar([{ appId: 'a1', nome: 'loja', local: 'main', repositorio: 'loja', mapa }], { quadros: false })

  it('desenha os ids como texto, sem erro', () => {
    expect(problemas.filter((p) => p.tipo === 'erro')).toEqual([])
    expect(desenho.cartoes.map((c) => c.componente.id)).toEqual(['api&calc', 'x" & calc & "', '%COMSPEC%', '..'])
  })

  it('as pastas que sairiam da pasta do app têm aviso e não abrem', () => {
    const fora = ['src/..', '..\\..\\Windows\\System32', 'C:\\Windows', '/etc']
    expect(problemas.filter((p) => p.tipo === 'aviso').map((p) => p.texto)).toEqual(
      fora.map((pasta) => `O componente "api&calc" tem a pasta "${pasta}", fora da pasta do app; ela não abre no VS Code`),
    )
    for (const pasta of fora) expect(caminhoNaPasta(PASTA, pasta), pasta).toBeNull()
  })

  it('o que abre fica dentro da pasta do app, e os caracteres do cmd ficam para o Rust', () => {
    const abertos = desenho.cartoes.flatMap((c) => c.componente.pastas ?? []).flatMap((p) => caminhoNaPasta(PASTA, p) ?? [])
    expect(abertos).toEqual([
      `${PASTA}\\src&calc`,
      `${PASTA}\\x" & calc & "`,
      `${PASTA}\\%COMSPEC%`,
      `${PASTA}\\a|b^c<d>e`,
      `${PASTA}\\!PATH!`,
      `${PASTA}\\banco`,
      PASTA,
    ])
    for (const caminho of abertos) {
      expect(caminho === PASTA || caminho.startsWith(`${PASTA}\\`)).toBe(true)
      expect(caminho.split('\\')).not.toContain('..')
    }
  })

  it('o pedido "corrigir" com os problemas dele não leva nada que o shell leia', () => {
    const textos = [...problemas, ...desenho.problemas].map((p) => p.texto)
    expect(textos.length).toBeGreaterThan(0)
    const pedido = textoDoPedido({ tipo: 'corrigir', problemas: textos }, 'C:/ferramentas/vl.exe')
    // Os de pedidos.ts; o Rust ainda limpa o pedido (pedido_seguro) antes da linha do PowerShell.
    expect(pedido).not.toMatch(/[;"&|<>^%!]/)
    expect(pedido).toContain("O componente 'api calc' tem a pasta 'src/..'")
  })
})
