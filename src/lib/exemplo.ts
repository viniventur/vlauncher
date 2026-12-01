// A Api de mentira para o `pnpm dev` no navegador: dados de exemplo e execuções que imitam a saída
// do Vite. Não entra no app instalado (o api.ts só importa este arquivo fora do Tauri).

import type { Api } from './api'
import { MAPA_DA_API, MAPA_DA_LOJA, MAPA_DO_PAINEL } from './arquitetura/exemplos'
import type { Mapa } from './arquitetura/formato'
import type {
  Amostra,
  Config,
  Conteiner,
  Execucao,
  LeituraDoMapa,
  Linha,
  Locais,
  PedidoDoCanal,
  Projeto,
  SituacaoDoMapa,
  Worktree,
} from './tipos'
import { nomeDaPasta } from './texto'
import { useUi } from './ui'

const ouvintes = {
  estado: new Set<(e: Execucao) => void>(),
  linhas: new Set<(id: string, l: Linha[]) => void>(),
  removida: new Set<(id: string) => void>(),
  amostra: new Set<(a: Amostra) => void>(),
  canal: new Set<(p: PedidoDoCanal) => void>(),
}
const execucoes = new Map<string, { e: Execucao; linhas: Linha[]; timer?: number }>()
const imagens = new Map<string, string>()

// Projetos fictícios.
const configInicial: Config = {
  versao: 1,
  tema: 'escuro',
  grupos: [
    {
      id: 'g1',
      nome: 'Trabalho',
      pasta: 'D:\\projetos\\trabalho',
      apps: [
        {
          id: 'a1',
          nome: 'loja-online',
          descricao: 'A loja, com o checkout e o painel de pedidos',
          pasta: 'D:\\projetos\\trabalho\\loja-online',
          variacoes: [
            { id: 'v1', nome: 'dev:all', comando: 'npm run dev:all', env: [], abrirQuandoPronto: true, noTerminal: false },
            { id: 'v2', nome: 'preview', comando: 'npm run preview', env: [], abrirQuandoPronto: false, noTerminal: false },
          ],
          variacaoPadrao: 'v1',
        },
        {
          id: 'a2',
          nome: 'api-pagamentos',
          pasta: 'D:\\projetos\\trabalho\\api-pagamentos',
          variacoes: [{ id: 'v3', nome: 'dev', comando: 'pnpm dev', env: [], abrirQuandoPronto: false, noTerminal: false }],
        },
        {
          id: 'a3',
          nome: 'painel-admin',
          pasta: 'D:\\projetos\\trabalho\\painel-admin',
          variacoes: [
            { id: 'v4', nome: 'dev:all', comando: 'npm run dev:all', env: [], abrirQuandoPronto: false, noTerminal: false },
            { id: 'v5', nome: 'staging:all', comando: 'npm run staging:all', env: [], abrirQuandoPronto: false, noTerminal: false },
          ],
        },
        {
          id: 'a4',
          nome: 'auth-service',
          pasta: 'D:\\projetos\\trabalho\\auth-service',
          variacoes: [
            { id: 'v6', nome: 'docker (dev)', comando: 'docker compose -f docker-compose.dev.yml up', env: [], abrirQuandoPronto: false, noTerminal: false },
          ],
        },
      ],
      // O front da loja e a API de pagamentos, em repositórios separados: a API sobe primeiro.
      subgrupos: [{ id: 's1', nome: 'loja', apps: ['a2', 'a1'] }],
    },
    {
      id: 'g2',
      nome: 'Pessoal',
      pasta: 'D:\\projetos\\pessoal',
      apps: [
        {
          id: 'a5',
          nome: 'site-pessoal',
          descricao: 'Portfólio e blog',
          pasta: 'D:\\projetos\\pessoal\\site-pessoal',
          variacoes: [{ id: 'v7', nome: 'dev', comando: 'pnpm dev', env: [], abrirQuandoPronto: true, noTerminal: false }],
        },
        {
          id: 'a6',
          nome: 'financas',
          pasta: 'D:\\projetos\\pessoal\\financas',
          variacoes: [{ id: 'v8', nome: 'dev', comando: 'npm run dev', env: [], abrirQuandoPronto: false, noTerminal: false }],
        },
      ],
    },
  ],
}

function salvo(): Config | null {
  try {
    const texto = localStorage.getItem('launcher-exemplo')
    return texto ? (JSON.parse(texto) as Config) : null
  } catch {
    return null
  }
}

const SAIDA_DO_VITE = [
  '> loja-online@1.0.0 dev:all',
  '> concurrently "npm run dev" "npm run dev:api"',
  '[1] [api] conectando no Postgres…',
  '[1] [api] Servidor em http://localhost:3001',
  '[0]   VITE v8.3.5  ready in 812 ms',
  '[0]   ➜  Local:   http://localhost:8080/',
  '[0]   ➜  Network: http://192.168.0.12:8080/',
]

// A API de pagamentos (a2) tem a saída dela, na porta do `vivo` do mapa dela, e o resto imita o Vite.
const SAIDAS: Record<string, { inicio: string[]; batida: () => string; portas: number[] }> = {
  a2: {
    inicio: ['> api-pagamentos@2.3.0 dev', '> tsx watch src/servidor.ts', 'migrações em dia (42)', 'API de pagamentos em http://localhost:3000'],
    batida: () => `POST /pagamentos/pix 201 em ${(Math.random() * 60 + 20).toFixed(0)} ms`,
    portas: [3000],
  },
}
const saidaDoVite = (rotulo: string) => ({
  inicio: SAIDA_DO_VITE,
  batida: () => `[1] [api] GET /api/saude 200 em ${(Math.random() * 40).toFixed(0)} ms`,
  portas: rotulo.includes('all') ? [3001, 8080] : [5173],
})
const saidaDe = (e: Pick<Execucao, 'appId' | 'rotulo'>) => SAIDAS[e.appId] ?? saidaDoVite(e.rotulo)

function ouvir<T>(conjunto: Set<T>, cb: T) {
  conjunto.add(cb)
  return () => void conjunto.delete(cb)
}

function emitir(e: Execucao) {
  for (const cb of ouvintes.estado) cb({ ...e })
}

function iniciar(pedido: Parameters<Api['iniciarExecucao']>[0]): Execucao {
  const e: Execucao = {
    id: `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    appId: pedido.appId,
    variacaoId: pedido.variacaoId,
    rotulo: pedido.rotulo,
    local: pedido.local,
    pasta: pedido.pasta,
    comando: pedido.comando,
    pid: 1000 + Math.floor(Math.random() * 9000),
    inicio: Date.now(),
    fim: null,
    codigo: null,
    estado: 'rodando',
    parada: false,
    url: pedido.url,
    origem: pedido.origem ?? null,
  }
  const registro: { e: Execucao; linhas: Linha[]; timer?: number } = { e, linhas: [] }
  execucoes.set(e.id, registro)
  const saida = saidaDe(e)
  let i = 0
  registro.timer = window.setInterval(() => {
    const texto = i < saida.inicio.length ? saida.inicio[i]! : saida.batida()
    const linha: Linha = { n: i, texto, erro: i === 2 && pedido.rotulo.includes('staging') }
    i++
    registro.linhas.push(linha)
    for (const cb of ouvintes.linhas) cb(e.id, [linha])
    // O endereço do app: o "Local:" do Vite, ou o da API.
    const endereco = /(?:Local:|pagamentos em)\s+(http:\/\/localhost:\d+\/?)/.exec(texto)?.[1]
    if (!e.url && endereco) {
      e.url = endereco
      emitir(e)
    }
  }, 450)
  return e
}

// O monitor de mentira: de 2 em 2 s, uma CPU e uma memória que passeiam para cada execução rodando.
// A memória sobe aos poucos e o coletor de lixo a devolve perto do peso do app (em MB), como no Node.
const PESO: Record<string, number> = { a1: 420, a2: 180, a3: 360, a5: 230 }
const passeio = new Map<string, { cpu: number; memoria: number }>()
let havia = false
window.setInterval(() => {
  const rodando = [...execucoes.values()].filter((r) => r.e.estado !== 'encerrada')
  if (rodando.length === 0 && !havia) return
  havia = rodando.length > 0
  const mb = 1024 ** 2
  const amostra: Amostra = {
    instante: Date.now(),
    nucleos: 16,
    cpuMaquina: 0,
    memoriaUsada: 9.8 * 1024 * mb,
    memoriaTotal: 16 * 1024 * mb,
    execucoes: rodando.map(({ e }) => {
      const peso = (PESO[e.appId] ?? 280) * mb
      const antes = passeio.get(e.id) ?? { cpu: 4, memoria: peso }
      // Um servidor de desenvolvimento parado: pouca CPU, com um pico de vez em quando (um rebuild).
      const rebuild = Math.random() < 0.07
      const cresce = antes.memoria + Math.random() * 4 * mb + (rebuild ? 30 * mb : 0)
      const agora = {
        cpu: Math.min(30, Math.max(0.3, antes.cpu * 0.6 + Math.random() * 3 + (rebuild ? 12 : 0))),
        memoria: cresce > peso * 1.18 ? peso * (0.93 + Math.random() * 0.04) : cresce,
      }
      passeio.set(e.id, agora)
      const vite = agora.memoria * 0.62
      return {
        id: e.id,
        cpu: agora.cpu,
        memoria: agora.memoria,
        portas: saidaDe(e).portas,
        quantos: 6,
        processos: [
          { pid: e.pid + 4, nome: 'node.exe', cpu: agora.cpu * 0.7, memoria: vite },
          { pid: e.pid + 9, nome: 'node.exe', cpu: agora.cpu * 0.2, memoria: agora.memoria * 0.24 },
          { pid: e.pid + 12, nome: 'esbuild.exe', cpu: agora.cpu * 0.1, memoria: agora.memoria * 0.09 },
          { pid: e.pid + 1, nome: 'node.exe', cpu: 0, memoria: agora.memoria * 0.03 },
          { pid: e.pid, nome: 'cmd.exe', cpu: 0, memoria: agora.memoria * 0.01 },
          { pid: e.pid + 2, nome: 'conhost.exe', cpu: 0, memoria: agora.memoria * 0.01 },
        ],
      }
    }),
  }
  // A máquina inteira inclui os apps.
  amostra.cpuMaquina = Math.min(100, amostra.execucoes.reduce((s, u) => s + u.cpu, 0) + 7 + Math.random() * 8)
  for (const cb of ouvintes.amostra) cb(amostra)
}, 2000)

// No console do navegador, o que o `vl` faria: vl('status'), vl('rodar', { app: 'loja' }).
let proximoPedido = 1
Object.assign(window, {
  vl: (comando: string, args: PedidoDoCanal['args'] = {}, pasta: string | null = null) => {
    for (const cb of ouvintes.canal) cb({ id: proximoPedido++, comando, args, pasta })
  },
})

// A arquitetura de mentira: os mapas da loja-online, da api-pagamentos e do painel-admin, este com problemas no
// arquivo (./arquitetura/exemplos.ts), cada um com uma data de modificação fixa. Os outros apps não têm mapa.
const MAPAS: Record<string, { mapa: Mapa; modificado: number }> = {
  'loja-online': { mapa: MAPA_DA_LOJA, modificado: Date.UTC(2026, 10, 29, 17, 42) },
  'api-pagamentos': { mapa: MAPA_DA_API, modificado: Date.UTC(2026, 10, 28, 13, 5) },
  'painel-admin': { mapa: MAPA_DO_PAINEL, modificado: Date.UTC(2026, 10, 25, 10, 20) },
}

const parametro = (nome: string) => new URLSearchParams(window.location.search).get(nome)

/** A pasta do app do `?quebrar=a1`, cujo mapa quebra depois da primeira leitura. */
function quebrado(): string | null {
  const app = configInicial.grupos.flatMap((g) => g.apps).find((a) => a.id === parametro('quebrar'))
  return app ? nomeDaPasta(app.pasta) : null
}

/** O mapa no meio de uma edição: uma vírgula a menos, e o JSON não abre (com a linha e a coluna do erro). */
function semUmaVirgula(texto: string): string {
  const linhas = texto.split('\n')
  const i = linhas.findIndex((linha, n) => n >= 20 && linha.endsWith(','))
  if (i >= 0) linhas[i] = linhas[i]!.slice(0, -1)
  return linhas.join('\n')
}

/** O app de exemplo da pasta: a principal dele ou uma worktree dentro dela. */
const appDaPasta = (pasta: string) => pasta.split(/[\\/]/).find((parte) => Object.hasOwn(MAPAS, parte))

// O docker compose da API de pagamentos de pé: o banco saudável, o Redis sem healthcheck e a fila subindo.
const PASTA_DA_API = 'D:\\projetos\\trabalho\\api-pagamentos'
const CONTEINERES: Conteiner[] = [
  { pasta: PASTA_DA_API, servico: 'db', estado: 'running', saude: 'healthy' },
  { pasta: PASTA_DA_API, servico: 'redis', estado: 'running', saude: null },
  { pasta: PASTA_DA_API, servico: 'fila', estado: 'running', saude: 'starting' },
]

/**
 * O que o endereço pede, para conferir e capturar sem clicar: `?tema=claro` (ou `escuro`) e `?vidro` mudam a
 * aparência; `?arquitetura=app:a1` (ou `subgrupo:s1`) abre o canvas da arquitetura ao carregar, `&cartao=a2:api`
 * já com a gaveta daquele cartão aberta, e `&fluxo=a1:comprar&passo=3` já no modo fluxo, pausado no terceiro passo
 * (o número da barra; sem `passo`, no primeiro). Para a faixa de avisos: `&quebrar=a1` quebra o JSON do mapa daquele
 * app depois da primeira leitura (o canvas fica com a última versão boa), e `&docker=fora` faz o Docker não
 * responder.
 */
function pedidosDoEndereco(config: Config): Config {
  const parametros = new URLSearchParams(window.location.search)
  const tema = parametros.get('tema')
  if (tema === 'claro' || tema === 'escuro') config.tema = tema
  if (parametros.has('vidro')) config.vidro = true
  const arquitetura = /^(app|subgrupo):(.+)$/.exec(parametros.get('arquitetura') ?? '')
  const cartao = parametros.get('cartao')
  const fluxo = parametros.get('fluxo')
  const passo = Math.max(1, Number.parseInt(parametros.get('passo') ?? '1', 10) || 1)
  if (arquitetura) {
    useUi.getState().abrirArquitetura({
      tipo: arquitetura[1] as 'app' | 'subgrupo',
      id: arquitetura[2]!,
      ...(cartao && { cartao }),
      ...(fluxo && { fluxo: { chave: fluxo, passo: passo - 1 } }),
    })
  }
  return config
}

export const exemplo: Api = {
  caminhoDados: async () => 'C:\\Users\\voce\\AppData\\Roaming\\br.com.viniciusventura.launcher',
  carregarConfig: async () => pedidosDoEndereco(salvo() ?? structuredClone(configInicial)),
  salvarConfig: async (config) => localStorage.setItem('launcher-exemplo', JSON.stringify(config)),
  importarImagem: async () => '',
  async importarImagemColada(bytes, extensao) {
    const nome = `${Date.now().toString(36)}.${extensao}`
    imagens.set(nome, URL.createObjectURL(new Blob([bytes as BlobPart], { type: `image/${extensao}` })))
    return nome
  },
  removerImagem: async (nome) => void imagens.delete(nome),
  urlDaImagem: (nome) => imagens.get(nome) ?? '',
  localizarOrigem: async () => null,
  mostrarNoExplorer: async (caminho) => console.info('[exemplo] Explorer em', caminho),

  iniciarExecucao: async (pedido) => iniciar(pedido),
  async pararExecucao(id) {
    const r = execucoes.get(id)
    if (!r) return
    r.e.estado = 'parando'
    r.e.parada = true
    emitir(r.e)
    window.setTimeout(() => {
      window.clearInterval(r.timer)
      r.e.estado = 'encerrada'
      r.e.fim = Date.now()
      r.e.codigo = 1
      emitir(r.e)
    }, 500)
  },
  async pararTodas() {
    const rodando = [...execucoes.values()].filter((r) => r.e.estado === 'rodando')
    await Promise.all(rodando.map((r) => exemplo.pararExecucao(r.e.id)))
    return rodando.length
  },
  async reiniciarExecucao(id) {
    const r = execucoes.get(id)!
    window.clearInterval(r.timer)
    execucoes.delete(id)
    for (const cb of ouvintes.removida) cb(id)
    const { appId, variacaoId, rotulo, local, pasta, comando, url, origem } = r.e
    return iniciar({ appId, variacaoId, rotulo, local, pasta, comando, url, env: [], abrirQuandoPronto: false, origem })
  },
  async descartarExecucao(id) {
    window.clearInterval(execucoes.get(id)?.timer)
    execucoes.delete(id)
    for (const cb of ouvintes.removida) cb(id)
  },
  listarExecucoes: async () => [...execucoes.values()].map((r) => ({ ...r.e })),
  linhasDaExecucao: async (id) => execucoes.get(id)?.linhas ?? [],
  limparLinhas: async (id) => {
    const r = execucoes.get(id)
    if (r) r.linhas = []
  },

  async listarLocais(pasta): Promise<Locais> {
    const dia = 86400
    const agora = Date.now() / 1000
    const w = (x: Omit<Worktree, 'pasta'>): Worktree => ({ ...x, pasta: x.caminho })
    return {
      ehGit: true,
      subpasta: '',
      worktrees: [
        w({ caminho: pasta, branch: 'main', head: 'a5fd782cf', principal: true, podavel: false, travada: false, existe: true, precisaDependencias: false, arquivosFaltando: [], data: agora - 2 * dia }),
        w({ caminho: `${pasta}\\.claude\\worktrees\\feat-checkout-pix`, branch: 'feat/checkout-pix', head: 'e8af75467', principal: false, podavel: false, travada: false, existe: true, precisaDependencias: false, arquivosFaltando: [], data: agora - 3600 }),
        w({ caminho: `${pasta}\\.claude\\worktrees\\fix-frete-gratis`, branch: 'fix/frete-gratis', head: '654d10937', principal: false, podavel: false, travada: false, existe: true, precisaDependencias: true, arquivosFaltando: ['.env'], data: agora - 5 * 3600 }),
        w({ caminho: `${pasta}\\.claude\\worktrees\\revisao-release-1-4`, branch: null, head: 'd73bca15d', principal: false, podavel: false, travada: false, existe: true, precisaDependencias: false, arquivosFaltando: [], data: null }),
      ],
      branches: [
        { nome: 'develop', remota: false, data: agora - dia },
        { nome: 'feat/cupons-de-desconto', remota: false, data: agora - 4 * dia },
        { nome: 'origin/staging', remota: true, data: agora - 6 * dia },
      ],
    }
  },
  ondeEsta: async () => null,
  buscarBranches: async () => new Promise((r) => setTimeout(r, 800)),
  criarWorktree: async (repositorio, branch) => `${repositorio}\\.claude\\worktrees\\${branch.replace(/^origin\//, '').replaceAll('/', '-')}`,
  trocarBranch: async () => undefined,
  copiarArquivosLocais: async () => ['.env'],
  async inspecionarPasta(pasta): Promise<Projeto | null> {
    const nome = pasta.split('\\').pop() ?? pasta
    return {
      pasta,
      nome,
      ehGit: true,
      gerenciador: 'npm',
      tipo: 'node',
      sugestoes: [
        { nome: 'dev', comando: 'npm run dev' },
        { nome: 'dev:all', comando: 'npm run dev:all' },
        { nome: 'start', comando: 'npm run start' },
      ],
      outrosScripts: [{ nome: 'build', comando: 'npm run build' }],
    }
  },
  async escanearPasta(pasta) {
    const nomes = ['loja-online', 'api-pagamentos', 'painel-admin', 'auth-service', 'scripts-de-dados', 'design-system']
    const projetos = await Promise.all(nomes.map((n) => exemplo.inspecionarPasta(`${pasta}\\${n}`)))
    return projetos.filter((p): p is Projeto => p !== null)
  },

  async lerMapa(pasta, conhecido): Promise<LeituraDoMapa> {
    const nome = appDaPasta(pasta) ?? ''
    const doApp = MAPAS[nome]
    if (!doApp) return { estado: 'ausente' }
    const texto = JSON.stringify(doApp.mapa, null, 2)
    // O `?quebrar=`: quem já tem uma versão (a primeira leitura é a boa) recebe o arquivo um minuto depois, quebrado.
    if (conhecido !== null && nome === quebrado()) {
      const modificado = doApp.modificado + 60_000
      if (conhecido === modificado) return { estado: 'igual' }
      return { estado: 'lido', texto: semUmaVirgula(texto), modificado }
    }
    if (conhecido === doApp.modificado) return { estado: 'igual' }
    return { estado: 'lido', texto, modificado: doApp.modificado }
  },
  async situacaoDoMapa(pasta): Promise<SituacaoDoMapa | null> {
    const dia = 86400
    const agora = Math.floor(Date.now() / 1000)
    const app = appDaPasta(pasta)
    // A API mexeu no compose depois do mapa (o aviso de mapa velho); a loja está em dia.
    if (app === 'api-pagamentos') return { commit: 'a1b2c3d', data: agora - 3 * dia, editando: false, mudaram: ['docker-compose.yml'] }
    if (app === 'loja-online') return { commit: '5e6f7a8', data: agora - 2 * dia, editando: false, mudaram: [] }
    if (app === 'painel-admin') return { commit: '9c0d1e2', data: agora - 6 * dia, editando: false, mudaram: [] }
    return null
  },
  conteineres: async () => (parametro('docker') === 'fora' ? null : CONTEINERES.map((c) => ({ ...c }))),
  caminhoDoVl: async () => 'C:/Users/voce/AppData/Local/vlauncher/vl.exe',

  abrirUrl: async (url) => void window.open(url, '_blank'),
  abrirPasta: async () => undefined,
  abrirVscode: async (caminho) => console.info('[exemplo] VS Code em', caminho),
  abrirTerminal: async () => undefined,
  abrirClaude: async (pasta, comando, pedido) =>
    console.info('[exemplo] Claude Code:', comando, 'em', pasta, ...(pedido ? ['com o pedido:', pedido] : [])),

  // Sem diálogos do navegador (eles travam a página): a pasta padrão e o "sim" direto.
  escolherPasta: async (_titulo, padrao) => padrao ?? 'D:\\projetos\\trabalho',
  escolherImagem: async () => null,
  async confirmar(mensagem) {
    console.info('[exemplo] confirmado:', mensagem)
    return true
  },
  definirTemaDaJanela: async () => undefined,
  definirDesfoqueDaJanela: async () => undefined,
  manterVidroAtivo: async () => undefined,
  mostrarJanela: async () => undefined,

  responderCanal: async (id, resposta) => console.info(`[exemplo] vl #${id}`, resposta.ok ? 'ok' : 'falhou', `\n${resposta.erro ?? ''}${resposta.texto ?? ''}`),
  canalPronto: async () => undefined,
  aoPedirPeloCanal: async (cb) => ouvir(ouvintes.canal, cb),
  aoAmostrar: async (cb) => ouvir(ouvintes.amostra, cb),

  aoMudarExecucao: async (cb) => ouvir(ouvintes.estado, cb),
  aoChegarLinhas: async (cb) => ouvir(ouvintes.linhas, cb),
  aoRemoverExecucao: async (cb) => ouvir(ouvintes.removida, cb),
  aoAbrirBusca: async () => () => undefined,
  aoArrastarArquivos: async () => () => undefined,
}
