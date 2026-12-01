// O botão que abre o Claude Code na pasta do app com o pedido já escrito (gerar, atualizar ou corrigir o mapa). Com
// uma conta, abre direto; com mais, o menu das contas, como o do painel (o ponto da cor de cada uma e o comando ao
// lado). O pedido termina com o caminho do `vl`, para o Claude instalar a skill se ela faltar.

import { Bot, ChevronDown } from 'lucide-react'
import { api } from '../../lib/api'
import { textoDoPedido, type PedidoAoClaude } from '../../lib/arquitetura/pedidos'
import { avisar, avisarErro } from '../../lib/avisos'
import { contasDoClaude, corDaConta } from '../../lib/claude'
import { useConfig } from '../../lib/config'
import { caminhoCurto } from '../../lib/texto'
import type { ContaClaude } from '../../lib/tipos'
import { Menu } from '../Flutuante'
import { useCanvas } from './contexto'

interface Props {
  pasta: string
  pedido: PedidoAoClaude
  /** "Gerar com o Claude Code"; no botão só de ícone, vai no `title`. */
  rotulo: string
  /** `botao`, o principal da área; `botao-2`, o secundário; `icone`, só o ícone. */
  estilo: 'botao' | 'botao-2' | 'icone'
  pequeno?: boolean
  /** De que lado do botão o menu das contas se alinha. */
  lado?: 'esquerda' | 'direita'
  /** Dentro do mapa (num quadro): o clique não arrasta o mapa, e o menu fica fora do zoom. */
  noMapa?: boolean
}

export function BotaoDoClaude({ pasta, pedido, rotulo, estilo, pequeno = false, lado = 'direita', noMapa = false }: Props) {
  const contas = useConfig((s) => contasDoClaude(s.config))
  const { caminhoDoVl } = useCanvas()

  const abrir = async (conta: ContaClaude) => {
    try {
      const vl = await caminhoDoVl()
      await api.abrirClaude(pasta, conta.comando, textoDoPedido(pedido, vl))
      avisar(`Abri o Claude Code em ${caminhoCurto(pasta)} com o pedido.`)
    } catch (erro) {
      avisarErro(erro)
    }
  }

  const varias = contas.length > 1
  const classes = [
    estilo === 'icone' ? 'icone-botao' : estilo,
    pequeno && 'pequeno',
    estilo !== 'icone' && '[&>svg]:size-3.5',
    noMapa && 'nodrag nopan pointer-events-auto',
  ]
    .filter(Boolean)
    .join(' ')
  const botao = (clique: () => void, aberto?: boolean) => (
    <button
      className={classes}
      onClick={clique}
      title={`${estilo === 'icone' ? `${rotulo}. ` : ''}Abre o Claude Code em ${pasta}, com o pedido já escrito.`}
      {...(estilo === 'icone' && { 'aria-label': rotulo })}
      {...(varias && { 'aria-haspopup': 'menu' as const, 'aria-expanded': aberto })}
    >
      {estilo === 'icone' ? (
        <Bot className={pequeno ? 'size-4' : 'size-[1.15rem]'} />
      ) : (
        <>
          <Bot /> {rotulo}
          {varias && <ChevronDown className="-mr-0.5 size-3! opacity-70" />}
        </>
      )}
    </button>
  )

  const primeira = contas[0]
  if (!varias) return primeira ? botao(() => void abrir(primeira)) : null
  return (
    <Menu
      lado={lado}
      solto={noMapa}
      titulo="Abrir com a conta"
      gatilho={(alternar, aberto) => botao(alternar, aberto)}
      itens={contas.map((c, i) => ({
        rotulo: c.nome,
        detalhe: c.comando,
        icone: <span className={`size-2 rounded-full ${corDaConta(i)}`} />,
        acao: () => void abrir(c),
      }))}
    />
  )
}
