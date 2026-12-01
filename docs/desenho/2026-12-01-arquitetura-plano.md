# O mapa da arquitetura: plano de implementação

> Para quem executa: use a skill superpowers:subagent-driven-development (recomendada) ou
> superpowers:executing-plans, tarefa por tarefa, com commit ao fim de cada uma. As caixas (`- [ ]`) marcam
> o andamento. O desenho é o `2026-12-01-arquitetura.md`, nesta pasta.

**Objetivo:** o botão Arquitetura abre um canvas com o mapa do projeto, lido do `docs/arquitetura.json` da
pasta escolhida em "Onde rodar", com as setas animadas, os fluxos passo a passo e o estado ao vivo; no
subgrupo, os mapas dos apps juntos. O Claude Code mantém o mapa pela skill `vlauncher-arquitetura`.

**Arquitetura:** a lógica é pura e testada em `src/lib/arquitetura/`: conferir o arquivo, a grade, os
caminhos dos fluxos, o desenho (um mapa ou vários juntos) e o ao vivo. O núcleo em Rust só lê o arquivo
(nada mais da pasta), pergunta ao git (o mapa velho) e ao Docker (os contêineres). O canvas é um pedaço
carregado sob demanda, com o React Flow, que só desenha o que o `desenhar` devolve.

**Stack:** React 19, zustand, Tailwind 4, `@xyflow/react` 12 (a 13 saiu há duas semanas, com mudanças que
quebram); vitest; Rust (Tauri 2) com `serde`; o `vl`.

## Restrições globais

- O arquivo é `docs/arquitetura.json`, relativo à pasta do app (num monorepo, a subpasta do app), lido da
  pasta escolhida em "Onde rodar" (`pastaDoApp(app)`). O vlauncher nunca escreve nele.
- O Rust lê só esse caminho fixo dentro da pasta que recebe, até 1 MB.
- O `launcher.json` não muda de formato.
- Interface, código, testes e commits em português; nomes fictícios nos exemplos e nos testes (o
  repositório é público: o vamos-a-praia é do usuário e pode aparecer no desenho, não nos testes).
- A estética da marca: tinta, papel, o ciano só no que roda (e no fluxo, que é o que se mexe); a Source
  Serif nos títulos; nos dois temas e no liquid glass.
- Os ícones vêm só da lista do desenho (46 nomes do Lucide), importados um a um.
- `prefers-reduced-motion`: nada anda (as setas param, o fluxo pula a viagem).
- A cada tarefa: `pnpm test`, `pnpm typecheck` e `pnpm lint` passando (e `cargo test` nas tarefas com
  Rust, em `src-tauri`).

## Arquivos

| Arquivo | O que faz |
| --- | --- |
| `src/lib/arquitetura/formato.ts` (novo) | Os tipos do arquivo (`Mapa`, `Componente`...), `Problema`, as constantes |
| `src/lib/arquitetura/icones.ts` (novo) | Os 46 ícones: o nome no arquivo e o componente do Lucide |
| `src/lib/arquitetura/conferir.ts` (novo) | `lerMapa(texto)`: o JSON, a estrutura e as referências internas |
| `src/lib/arquitetura/grade.ts` (novo) | `posicionar(mapa)`: as células, as zonas, os avisos da grade; as medidas |
| `src/lib/arquitetura/fluxos.ts` (novo) | `caminho` (o mais curto, nos dois sentidos), `tempoNoPasso` |
| `src/lib/arquitetura/desenho.ts` (novo) | `desenhar(entradas, { quadros })`: o que o canvas desenha, de um mapa ou de vários |
| `src/lib/arquitetura/vivo.ts` (novo) | O estado de cada componente (porta e contêiner) e a seta acesa |
| `src/lib/arquitetura/pedidos.ts` (novo) | Os pedidos ao Claude Code (gerar, atualizar, corrigir) |
| `src/lib/arquitetura/*.test.ts` (novos) | Os testes de cada um |
| `src-tauri/src/arquitetura.rs` (novo) | `ler_mapa`, `situacao_do_mapa`, `conteineres` |
| `src-tauri/src/sistema.rs` | `abrir_claude` com o pedido; `caminho_do_vl` |
| `src-tauri/src/lib.rs` | Registrar os comandos novos |
| `src-tauri/src/bin/vl.rs` | O comando `arquitetura` e o `--validar`; o `instalar-skill` grava as duas skills |
| `claude-code/vlauncher-arquitetura/SKILL.md` (novo) | A skill |
| `src/lib/tipos.ts` | `PedidoDoCanal.args.validar` e os tipos que o Rust devolve |
| `src/lib/api.ts`, `src/lib/exemplo.ts` | A ponte nova e os mapas de exemplo |
| `src/lib/canal.ts` | O `vl arquitetura` |
| `src/lib/ui.ts` | A arquitetura aberta |
| `src/components/Arquitetura.tsx` (novo) | Monta o canvas sob demanda (`lazy`) |
| `src/components/arquitetura/*.tsx` (novos) | O canvas, o cartão, a zona, o quadro, a seta, a gaveta, a barra do fluxo, a faixa |
| `src/styles/arquitetura.css` (novo) | As setas animadas e o que o Tailwind não alcança no React Flow |
| `src/App.tsx`, `Painel.tsx`, `PainelSubgrupo.tsx`, `Busca.tsx` | Onde o canvas abre |
| `README.md` | A seção, o `vl arquitetura`, a skill, a privacidade |

## Tarefas

### 1. O formato e o conferir

**Arquivos:** `src/lib/arquitetura/formato.ts`, `icones.ts`, `conferir.ts`, `conferir.test.ts`.

**Produz:**

```ts
// formato.ts
export const VERSAO_DO_MAPA = 1
export const ARQUIVO_DO_MAPA = 'docs/arquitetura.json'
export interface Zona { id: string; nome: string; icone?: string }
export interface Vivo { servico?: string; porta?: number }
export interface Componente {
  id: string; nome: string; papel?: string; icone?: string; zona?: string; coluna?: number; linha?: number
  descricao?: string; tecnologias?: string[]; pastas?: string[]; url?: string; vivo?: Vivo; repositorio?: string
}
export interface Ligacao { de: string; para: string; rotulo?: string; tracejada?: boolean }
export interface Passo { em: string; texto: string; segue?: string }
export interface Fluxo { id: string; nome: string; passos: Passo[] }
export interface Mapa {
  versao: number; nome?: string; resumo?: string; conferido?: string; entrada?: string
  zonas: Zona[]; componentes: Componente[]; ligacoes: Ligacao[]; fluxos: Fluxo[]
}
export interface Problema { tipo: 'erro' | 'aviso'; texto: string }
export const temErro = (problemas: Problema[]) => problemas.some((p) => p.tipo === 'erro')

// icones.ts
export const ICONES: Record<string, LucideIcon>   // as 46 chaves do desenho, em kebab-case
export const ICONE_PADRAO = 'box'
export function iconeDe(nome?: string): LucideIcon // desconhecido → Box

// conferir.ts
export interface Conferido { mapa: Mapa | null; problemas: Problema[] }
export function lerMapa(texto: string): Conferido
```

`lerMapa`, campo a campo (os textos dos problemas em português, com o id entre aspas):

- JSON que não abre: `mapa: null` e o erro "O JSON não abre (linha L, coluna C)". A linha e a coluna vêm da
  mensagem do `JSON.parse` (`line N column M`) ou, se ela só trouxer `position N`, são contadas no texto; sem
  nenhuma, o erro vai sem posição. Não é um objeto: erro "O arquivo precisa ser um objeto JSON".
- `versao` ausente ou não numérica: erro, e o mapa segue como versão 1. Maior que `VERSAO_DO_MAPA`: erro
  "Este mapa é de um vlauncher mais novo (versão N)", e o mapa segue com o que se conhece.
- Textos opcionais (`nome`, `resumo`, `conferido`, `papel`, `descricao`, `url`, `rotulo`) só entram se
  forem texto; listas opcionais (`tecnologias`, `pastas`) só com os itens de texto.
- Zonas: sem `id` ou sem `nome` (texto), ficam de fora, com aviso; id repetido, vale a primeira, com aviso.
- Componentes: sem `id` ou sem `nome`, erro e fica de fora; id repetido, erro e vale o primeiro.
  `coluna`/`linha` que não sejam inteiros ≥ 0 são ignoradas, com aviso. `zona` que não existe: aviso, e o
  componente fica solto (sem `zona`). `icone` fora da lista: aviso, e o valor fica (o desenho cai na caixa).
  `vivo`: só `servico` (texto) e `porta` (inteiro de 1 a 65535); vazio, some. `repositorio`: só texto.
- Ligações: `de` ou `para` que não existem, erro e fica de fora; de um componente para ele mesmo, aviso e
  fica de fora; `tracejada` só `true`.
- Fluxos: sem `id` ou sem `nome`, aviso e fica de fora; id repetido, aviso e vale o primeiro. Passo com `em`
  que não existe: erro e fica de fora; sem `texto`, vira `''`; `segue` só texto. Fluxo sem nenhum passo que
  valha: aviso e fica de fora.
- `entrada` que não existe: aviso, e some.

Testes (`conferir.test.ts`), com um mapa fictício pequeno (navegador, api, banco; uma zona; duas
ligações; um fluxo): o mapa bom sai igual e sem problemas; o JSON quebrado dá a linha e a coluna; cada erro e
cada aviso acima, com o que sobra do mapa; a versão mais nova dá erro e ainda devolve o mapa.

- [ ] Escrever os testes; rodar `pnpm test src/lib/arquitetura` e ver falhar.
- [ ] Implementar `formato.ts`, `icones.ts` e `conferir.ts`; rodar e ver passar.
- [ ] Commit: `feat: o formato do mapa da arquitetura e o conferir`.

### 2. A grade

**Arquivos:** `src/lib/arquitetura/grade.ts`, `grade.test.ts`.

**Consome:** `Mapa`, `Componente`, `Zona`, `Problema` (tarefa 1).

**Produz:**

```ts
export const CARTAO = { largura: 260, altura: 96 }
export const VAO = { x: 96, y: 64 }
export const FOLGA_DA_ZONA = 24
export const PASSO = { x: CARTAO.largura + VAO.x, y: CARTAO.altura + VAO.y }
export interface Celula { coluna: number; linha: number }
export interface Posicionado { componente: Componente; coluna: number; linha: number; x: number; y: number }
export interface CaixaDeZona { zona: Zona; x: number; y: number; largura: number; altura: number }
export interface Layout { componentes: Posicionado[]; zonas: CaixaDeZona[]; problemas: Problema[] }
export function posicionar(mapa: Mapa): Layout
export type Lado = 'top' | 'right' | 'bottom' | 'left'
export function lados(de: { x: number; y: number }, para: { x: number; y: number }): { saida: Lado; entrada: Lado }
```

- Primeiro, os componentes com célula, na ordem do arquivo. Uma célula já ocupada: aviso "A e B estão na
  mesma célula (C, L)", e o segundo vai para os pendentes, junto com os sem célula.
- Cada pendente, na ordem: com zona que já tem cartão, vai para a primeira coluna da zona, na linha seguinte
  à última da zona (descendo até achar célula livre). Zona sem cartão posicionado, ou sem zona: a coluna
  seguinte à última usada no mapa, a partir da linha 0; os pendentes seguintes da mesma zona (ou soltos)
  descem pela mesma coluna.
- `x = coluna * PASSO.x`, `y = linha * PASSO.y`.
- A caixa da zona: o retângulo das células dos cartões dela, com `FOLGA_DA_ZONA` em volta. Zona sem cartão
  não aparece.
- Avisos: duas zonas cujos retângulos de células se cruzam ("As zonas A e B se sobrepõem"); um cartão
  dentro do retângulo de uma zona que não é a dele ("X fica dentro da zona A, mas não é dela").
- `lados`: centros com o mesmo `x`, a seta desce (`bottom`→`top`) ou sobe; senão, sai pelo lado do alvo
  (`right`→`left` ou `left`→`right`).

Testes: as células do arquivo; a colisão; o pendente vai para baixo da zona; a zona nova vai para a coluna
seguinte e os pendentes dela descem; a caixa da zona com a folga; os dois avisos de sobreposição; os quatro
casos de `lados`.

- [ ] Testes, falhar; implementar; passar.
- [ ] Commit: `feat: a grade do mapa da arquitetura`.

### 3. Os caminhos dos fluxos

**Arquivos:** `src/lib/arquitetura/fluxos.ts`, `fluxos.test.ts`.

**Produz:**

```ts
export interface Aresta { chave: string; de: string; para: string }
export interface Trecho { aresta: string; de: string; para: string; volta: boolean }
export function caminho(arestas: Aresta[], de: string, para: string): Trecho[] | null
export const VIAGEM_POR_TRECHO_MS = 500
export function tempoNoPasso(texto: string): number // max(2500, 1500 + 45 ms por caractere)
```

- Busca em largura sobre as arestas nos dois sentidos; os vizinhos na ordem das arestas (o empate vai pela
  ordem do arquivo). `de === para`: `[]`. Sem caminho: `null`. `volta` quando o trecho anda contra a
  aresta.

Testes, sobre o grafo do exemplo do desenho (navegador→caddy→nginx→api; api→redis, api→postgres,
api→open-meteo): navegador até nginx passa pelo caddy; redis até open-meteo volta à api e segue; postgres
até navegador volta por todos (todos `volta`); o empate escolhe a primeira aresta; o desconectado dá
`null`; o mesmo componente dá `[]`; `tempoNoPasso`.

- [ ] Testes, falhar; implementar; passar.
- [ ] Commit: `feat: os caminhos dos fluxos da arquitetura`.

### 4. O desenho e o mapa juntado

**Arquivos:** `src/lib/arquitetura/desenho.ts`, `desenho.test.ts`.

**Consome:** `lerMapa` não (recebe o `Mapa` já lido), `posicionar`, `lados`, `caminho`.

**Produz:**

```ts
export interface EntradaDoDesenho {
  appId: string; nome: string; local: string
  /** O nome da pasta principal do app, para casar com o `repositorio` dos outros mapas. */
  repositorio: string
  mapa: Mapa | null
}
export interface Referencia { repositorio: string; appId: string | null }
export interface CartaoDesenhado { chave: string; appId: string; componente: Componente; x: number; y: number; referencia?: Referencia }
export interface ZonaDesenhada { chave: string; appId: string; zona: Zona; x: number; y: number; largura: number; altura: number }
export interface QuadroDesenhado { chave: string; appId: string; nome: string; local: string; x: number; y: number; largura: number; altura: number; vazio: boolean }
export interface SetaDesenhada { chave: string; de: string; para: string; rotulo?: string; tracejada?: boolean; saida: Lado; entrada: Lado }
export interface PassoDesenhado { em: string; texto: string }
export interface FluxoDesenhado { chave: string; appId: string; nome: string; passos: PassoDesenhado[] }
export interface Desenho {
  cartoes: CartaoDesenhado[]; zonas: ZonaDesenhada[]; quadros: QuadroDesenhado[]
  setas: SetaDesenhada[]; fluxos: FluxoDesenhado[]; problemas: Problema[]
}
export interface OpcoesDoDesenho {
  /** Mapa juntado: cada entrada num quadro, as referências resolvidas. */
  quadros: boolean
  /** O app do launcher com essa pasta (ou esse nome), para o cartão de referência abrir o mapa dele. */
  appDoRepositorio?: (repositorio: string) => string | null
}
export function desenhar(entradas: EntradaDoDesenho[], opcoes: OpcoesDoDesenho): Desenho
export const chaveDe = (appId: string, id: string) => `${appId}:${id}`
export const chaveDoQuadro = (appId: string) => `quadro:${appId}`
```

- Toda chave leva o app na frente (`chaveDe`), com ou sem quadros.
- Sem quadros (um app): os cartões nas posições da grade; um componente com `repositorio` vira cartão de
  referência (`referencia.appId` pelo `appDoRepositorio`). Num passo com `segue` cujo `em` é um cartão de
  referência, o texto ganha " Continua no mapa de X.".
- Com quadros: a ordem das entradas segue as referências (quem tem um componente cujo `repositorio` casa
  com outra entrada vem antes dela; o empate e o ciclo ficam na ordem recebida). Cada quadro tem 32 px de
  folga e 44 px de faixa do título em cima; o seguinte começa depois de `PASSO.x` de vão; todos com `y = 0`.
  A entrada sem mapa vira um quadro vazio do tamanho de um cartão. O `repositorio` casa com uma entrada pelo
  `repositorio` dela ou pelo nome, sem diferenciar maiúsculas (`chaveDoNome` de `apps.ts`).
- A referência resolvida some: as setas e os passos que chegavam nela vão para a `entrada` do outro mapa;
  sem `entrada` (ou sem mapa), para o quadro dele (`chaveDoQuadro`), e, sem `entrada` num mapa que existe,
  um aviso do app que não diz a entrada (é o mapa dele que precisa mudar): "O mapa não diz a entrada: a
  seta de Y, de Z, chega no quadro", com Y o componente de onde a seta sai e Z o app dele.
- `segue` no mapa juntado: o passo dá lugar aos passos do fluxo citado no outro mapa (expandidos do mesmo
  jeito); depois deles, o fluxo continua. Fluxo citado que não existe: aviso, e o passo fica (com o `em`
  redirecionado). Ciclo: aviso "O fluxo X volta para ele mesmo pelo segue", e o passo fica.
- Os lados de cada seta saem de `lados`, pelos centros (de cartão ou de quadro).
- Os nomes dos fluxos levam o app na frente com quadros ("loja-front · Fechar a compra").
- Os problemas: os da grade de cada mapa e os do desenho; com quadros, com o nome do app na frente
  ("loja-front: ..."). Um passo sem caminho pelas setas (`caminho` dá `null`) é aviso "No fluxo F, não há
  caminho de A até B".

Testes, com o par fictício `loja-front` (navegador → referência a `loja-api`, fluxo "comprar" com `segue`) e
`loja-api` (`entrada: nginx`, nginx → api → postgres, fluxo "criar-pedido"): um mapa só (as chaves, a
referência com o app achado, o texto "Continua no mapa"); juntado (o front antes da API mesmo vindo depois,
o deslocamento do segundo quadro, a referência trocada pela entrada, o fluxo expandido e depois o passo de
volta ao navegador); sem `entrada` (a seta vai ao quadro, com aviso); entrada sem mapa (quadro vazio); o
`segue` em ciclo (aviso, sem laço infinito); o passo sem caminho (aviso).

- [ ] Testes, falhar; implementar; passar.
- [ ] Commit: `feat: o desenho do mapa e os mapas juntos do subgrupo`.

### 5. O ao vivo e os pedidos ao Claude Code

**Arquivos:** `src/lib/arquitetura/vivo.ts`, `vivo.test.ts`, `pedidos.ts`, `pedidos.test.ts`; `src/lib/tipos.ts`.

**Produz:**

```ts
// tipos.ts (o que o Rust devolve)
export interface Conteiner { pasta: string; servico: string; estado: string; saude: string | null }
export type LeituraDoMapa =
  | { estado: 'ausente' } | { estado: 'pastaSumiu' } | { estado: 'igual' }
  | { estado: 'lido'; texto: string; modificado: number }
export interface SituacaoDoMapa { commit: string | null; data: number | null; editando: boolean; mudaram: string[] }

// vivo.ts
export type Estado = 'rodando' | 'subindo' | 'falha' | 'parado'
export interface FontesDoVivo { pasta: string; portas: number[]; conteineres: Conteiner[] | null }
export function estadoDoConteiner(c: Conteiner): Estado
export function estadoDoComponente(vivo: Vivo | undefined, fontes: FontesDoVivo): Estado | null
export function setaAcesa(a: Estado | null, b: Estado | null): boolean
export function portasDoApp(execucoes: Execucao[], uso: Record<string, Uso>, appId: string, pasta: string): number[]

// pedidos.ts
export type PedidoAoClaude = { tipo: 'gerar' } | { tipo: 'atualizar'; mudaram?: string[] } | { tipo: 'corrigir'; problemas: string[] }
export function textoDoPedido(pedido: PedidoAoClaude, vl: string | null): string
```

- `estadoDoConteiner`: `running` com saúde `starting` → subindo, `unhealthy` → falha, senão rodando;
  `restarting` → falha; o resto → parado.
- `estadoDoComponente`: sem `vivo` (ou vazio) → `null`. A porta nas `portas` → rodando. Com `servico`: sem
  resposta do Docker (`conteineres === null`) → `null`; senão o contêiner do serviço cuja pasta é a mesma
  (`mesmaPasta`) → o estado dele, e nenhum → parado. Só com porta, fora das portas → parado.
- `setaAcesa`: alguma ponta rodando e nenhuma parada ou com falha (`null` não conta).
- `portasDoApp`: as portas das execuções ativas do app naquela pasta, sem repetir.
- `textoDoPedido`: os textos do desenho, sem `;`, `"`, `&`, `|`, `<`, `>`, `^`, `%` (o Rust também limpa);
  os problemas juntos com " / "; o fim "Se a skill não estiver disponível, instale com VL instalar-skill e
  leia o SKILL.md dela." só com o caminho do `vl`.

Testes: cada linha das regras acima; os três pedidos, com e sem o `vl`, sem os caracteres proibidos.

- [ ] Testes, falhar; implementar; passar.
- [ ] Commit: `feat: o estado ao vivo da arquitetura e os pedidos ao Claude Code`.

### 6. O núcleo: ler o mapa, o git e o Docker

**Arquivos:** `src-tauri/src/arquitetura.rs` (novo), `sistema.rs`, `lib.rs`; `src/lib/api.ts`,
`src/lib/exemplo.ts`.

**Produz** (Tauri):

```rust
#[tauri::command] pub async fn ler_mapa(pasta: String, conhecido: Option<u64>) -> Result<Leitura, String>
// Leitura (serde tag "estado", camelCase): Ausente | PastaSumiu | Igual | Lido { texto, modificado (ms) }
#[tauri::command] pub async fn situacao_do_mapa(pasta: String) -> Result<Option<SituacaoDoMapa>, String> // None: sem git
#[tauri::command] pub async fn conteineres() -> Result<Option<Vec<Conteiner>>, String> // None: Docker fora do ar
#[tauri::command] pub fn caminho_do_vl() -> Option<String>
#[tauri::command] pub fn abrir_claude(pasta: String, comando: String, pedido: Option<String>) -> Result<(), String>
```

E na `Api` (`api.ts`): `lerMapa(pasta, conhecido)`, `situacaoDoMapa(pasta)`, `conteineres()`,
`caminhoDoVl()`, e `abrirClaude(pasta, comando, pedido?)`.

- `ler_mapa`: pasta inexistente → `PastaSumiu`; sem o arquivo → `Ausente`; a data de modificação igual a
  `conhecido` → `Igual`; mais de 1 MB → erro "O docs/arquitetura.json passa de 1 MB."; senão `Lido`.
- `situacao_do_mapa`: `git -C pasta log -1 --format=%h%x09%ct -- docs/arquitetura.json` (a base);
  `git status --porcelain -- docs/arquitetura.json` não vazio → `editando`; sem base ou editando, `mudaram`
  vazio; senão os arquivos de infraestrutura (`eh_infra`) de `git diff --name-only <base> HEAD` e do
  `git status --porcelain` inteiro (com o `->` dos renomeados), sem repetir, em ordem. Fora de um
  repositório → `None`.
- `eh_infra(caminho)`: pelo nome, sem diferenciar maiúsculas: `docker-compose*`/`compose*` com `.yml` ou
  `.yaml`; `dockerfile*` e `*.dockerfile`; com `nginx` e `.conf` no nome; `caddyfile*`; `.env.example`;
  `*.tf`; `fly.toml`, `vercel.json`, `netlify.toml`, `render.yaml`, `procfile`; e o que estiver em
  `.github/workflows/`.
- `conteineres`: `docker ps -a --filter label=com.docker.compose.project --format` com as etiquetas
  `working_dir` e `service`, o `.State` e o `.Status` separados por `|`; espera até 3 s (senão mata e
  devolve `None`); erro ao rodar ou código diferente de 0 → `None`. A saúde sai do `Status`: `(healthy)`,
  `(unhealthy)`, `(health: starting)`.
- `abrir_claude`: o pedido limpo (`pedido_seguro`: só letras, números, espaço e `.,:()/-_'?!`, o resto vira
  espaço, os espaços seguidos viram um) vai entre aspas simples do PowerShell (`'` dobrada) depois do
  comando da conta.
- `caminho_do_vl`: o `vl.exe` ao lado do executável, se existir, com barras `/`.
- `exemplo.ts`: mapas de mentira para a `loja-online` (o front, com a referência à `api-pagamentos` e o
  `segue`) e a `api-pagamentos` (com `entrada`, três fluxos e `vivo`); contêineres de mentira para a
  `api-pagamentos`; a situação com o `docker-compose.yml` mudado na `api-pagamentos`; os outros apps sem
  mapa.

Testes (Rust): `eh_infra` (cada padrão e um que não é); `ler_conteineres` (a linha boa, a saúde, a linha
vazia); `pedido_seguro` e a linha do PowerShell; `ler_mapa` numa pasta temporária (ausente, lido, igual,
grande demais, pasta sumiu).

- [ ] Testes, falhar (`cargo test` em `src-tauri`); implementar; passar.
- [ ] A ponte e o exemplo; `pnpm typecheck`.
- [ ] Commit: `feat: o núcleo lê o mapa, pergunta ao git e ao Docker`.

### 7. A skill e o vl arquitetura

**Arquivos:** `claude-code/vlauncher-arquitetura/SKILL.md` (novo), `src-tauri/src/bin/vl.rs`,
`src/lib/canal.ts`, `src/lib/tipos.ts`, `src/lib/ui.ts`, `src/lib/arquitetura/skill.test.ts` (novo).

**Produz:** `useUi().arquitetura: AlvoDaArquitetura | null` e `abrirArquitetura(alvo | null)`, com
`AlvoDaArquitetura = { tipo: 'app' | 'subgrupo'; id: string }`; o comando `arquitetura` no canal; o
`--validar` no `vl`.

- A skill, como no desenho: a descrição que dispara, o formato (com o exemplo do vamos-a-praia), a lista de
  ícones, como desenhar, o `vivo`, o outro repositório, as regras, o `vl arquitetura`. O caminho do `vl`
  como na skill de hoje (`$LOCALAPPDATA/vlauncher/vl.exe`, trocado na instalação).
- `skill.test.ts`: a lista de ícones da skill é a mesma de `ICONES` (lida do SKILL.md com `?raw`).
- `vl.rs`: `arquitetura` (apelidos `mapa`, `architecture`); `--validar` (`--conferir`, `--validate`) vira
  `args.validar`; com o launcher fechado, abre-o (na bandeja se for só para validar); o `instalar-skill`
  grava as duas skills e diz onde; a ajuda ganha as linhas. Testes das opções e da skill nova embutida.
- `canal.ts`: sem `--validar`, abre a arquitetura do app ou do subgrupo (`achar`) e traz a janela. Com
  `--validar`: o app (na worktree de onde o `vl` foi chamado, senão a de "Onde rodar") ou cada app do
  subgrupo (e as referências entre eles, pelo `desenhar` com quadros); sem nome e fora de um app, a pasta
  atual. Responde "ok: N componentes, M ligações, K fluxos" (mais os avisos) ou os problemas, com `ok:
  false` só havendo erro.

- [ ] Testes (skill e vl), falhar; implementar; passar (`pnpm test`, `cargo test`).
- [ ] Commit: `feat: a skill vlauncher-arquitetura e o vl arquitetura`.

### 8. O canvas

**Arquivos:** `package.json` (`@xyflow/react@^12.12.1`), `src/components/Arquitetura.tsx`,
`src/components/arquitetura/Canvas.tsx`, `Cartao.tsx`, `Zona.tsx`, `Quadro.tsx`, `Seta.tsx`,
`useMapas.ts`, `src/styles/arquitetura.css`; `App.tsx`, `Painel.tsx`, `PainelSubgrupo.tsx`, `Busca.tsx`.

- `Arquitetura.tsx`: com `useUi().arquitetura`, monta `lazy(() => import('./arquitetura/Canvas'))` num
  `Suspense`; fixo, `inset-0`, `z-40`, por cima dos painéis (os diálogos e a busca usam o `showModal` e
  ficam por cima dele).
- `useMapas(entradas)`: para cada app, `api.lerMapa(pastaDoApp(app), conhecido)` ao abrir e de 2 em 2 s;
  guarda o texto conferido e a última versão boa.
- `Canvas.tsx`: o cabeçalho (a capa ou o mosaico, o nome, onde, o resumo e "atualizado há..."), o React
  Flow (`nodesDraggable`, `nodesConnectable` e `elementsSelectable` desligados; `fitView` ao abrir; zoom de
  0,2 a 2; o fundo pontilhado; os botões +, − e enquadrar; o duplo clique enquadra), e o estado vazio.
  Os nós: `zona`, `quadro` e `cartao` (nessa ordem de camada); as arestas: `seta`.
- `Cartao.tsx`: 260 × 96, o ícone num ladrilho, o nome na serifa, o papel; quatro alças de cada tipo,
  invisíveis (`s-top`, `t-left`...); o tracejado e "↗ em X" na referência.
- `Zona.tsx`: o contorno tracejado e a pílula (o ícone e o nome) na borda de cima.
- `Seta.tsx`: o caminho ortogonal (`getSmoothStepPath`, cantos de 12 px), a ponta pelos marcadores
  próprios (um `<svg>` de `<defs>` no canvas), os pontinhos andando (`arquitetura.css`), o traço andando
  na tracejada, o rótulo numa pílula (`EdgeLabelRenderer`). Registra o caminho num mapa por chave, para a
  bolinha do fluxo.
- O Esc: os painéis ignoram o Esc com a arquitetura aberta; o canvas fecha a gaveta, depois o fluxo,
  depois ele mesmo.
- Os botões: **Arquitetura** no painel do app (depois do Claude Code) e no cabeçalho do subgrupo; na
  busca, "Arquitetura de X" para cada app e subgrupo.

- [ ] Instalar a dependência; implementar; abrir no `pnpm dev` (o modo de exemplo) e conferir a loja-online
  e a api-pagamentos nos dois temas.
- [ ] Commit: `feat: o canvas da arquitetura`.

### 9. O subgrupo, a gaveta, o realce e o ao vivo

**Arquivos:** `Canvas.tsx`, `Quadro.tsx`, `Gaveta.tsx` (novo), `useVivo.ts` (novo), `Cartao.tsx`, `Seta.tsx`.

- O subgrupo: as entradas são os apps dele (`appsDoSubgrupo`), cada um com a sua pasta; `desenhar` com
  quadros; o quadro com a capa pequena, "nome · local", e, vazio, "X ainda não tem mapa".
- A gaveta (22 rem, à direita, dentro do canvas): o detalhe do desenho. As pastas abrem no VS Code
  (`api.abrirVscode(pasta + '\\' + caminho)`), a porta abre no navegador quando está no ar, o `url` também;
  os nomes de quem chama e de quem é chamado selecionam aquele cartão; os fluxos têm o ▶.
- O realce: o mouse sobre um cartão destaca as setas dele e esmaece as outras.
- `useVivo`: as portas (`useExecucoes` e `useMonitor`) e, com algum `servico` no desenho, `api.conteineres()`
  ao abrir e de 3 em 3 s. O ponto no cartão (rodando, subindo, com falha, parado) e a seta acesa.

- [ ] Implementar; conferir no modo de exemplo (o subgrupo loja, o ao vivo de mentira).
- [ ] Commit: `feat: o subgrupo, a gaveta e o ao vivo no canvas`.

### 10. Os fluxos no canvas

**Arquivos:** `Canvas.tsx`, `BarraDoFluxo.tsx` (novo), `Bolinha.tsx` (novo), `Seta.tsx`.

- O menu **Fluxos**; escolher um entra no modo fluxo: o resto esmaece, o cartão do passo acende, a barra
  embaixo ("2 de 7 · texto", ◀, ⏸/▶, ▶, ✕; no fim, "Ver de novo").
- A viagem: os trechos de `caminhoNoDesenho` (do `desenho.ts`) entre o passo anterior e o atual; sem
  caminho, uma seta provisória tracejada. A bolinha (`ViewportPortal`, `offset-path` com o caminho
  registrado pela seta) anda cada trecho em `VIAGEM_POR_TRECHO_MS`, do fim para o começo quando `volta`;
  um trecho `dentro:` (do quadro para um cartão do mesmo app, no mapa juntado) não tem seta: a bolinha
  pula, sem viagem. Depois espera `tempoNoPasso(texto)`.
- O teclado: espaço pausa, ← e → andam um passo, Esc sai; o mouse sobre a barra segura o passo. Sem
  animação (`prefers-reduced-motion`), sem a viagem.

- [ ] Implementar; conferir os fluxos de exemplo (o do front que segue para a API, no subgrupo).
- [ ] Commit: `feat: os fluxos passo a passo no canvas`.

### 11. O Claude Code no canvas

**Arquivos:** `Canvas.tsx`, `Faixa.tsx` (novo), `BotaoDoClaude.tsx` (novo), `useSituacao.ts` (novo).

- `BotaoDoClaude`: com uma conta, um botão; com mais, o menu das contas (como no painel); chama
  `api.abrirClaude(pasta, conta.comando, textoDoPedido(pedido, vl))`, com o `vl` de `api.caminhoDoVl()`.
- O estado vazio tem **Gerar com o Claude Code**; o cabeçalho tem **Atualizar com o Claude Code** (no
  subgrupo, no título de cada quadro) e **Abrir o arquivo** (no VS Code).
- `useSituacao`: `api.situacaoDoMapa(pasta)` ao abrir e quando a data do arquivo muda.
- A faixa: o mapa velho ("Pode estar desatualizado: A e B mudaram depois do mapa.", **Atualizar com o
  Claude Code**, × que esconde até o launcher reabrir); o JSON quebrado ("O arquivo tem um erro na linha N:
  mostrando a última versão boa", ou o erro sozinho); os problemas ("3 problemas", que abrem a lista, e
  **Corrigir com o Claude Code**); "Docker fora do ar: sem o estado dos contêineres"; a pasta que sumiu; o
  arquivo grande demais.

- [ ] Implementar; conferir no modo de exemplo (a api-pagamentos com o mapa velho; um mapa quebrado).
- [ ] Commit: `feat: gerar, atualizar e corrigir o mapa com o Claude Code`.

### 12. A documentação e a conferência final

**Arquivos:** `README.md`, `docs/arquitetura*.webp` (se der para capturar).

- README: a seção "O mapa da arquitetura" em "O que ele faz"; o `vl arquitetura` na tabela e na ajuda; a
  skill nova em "Com o Claude Code" (o `vl instalar-skill` grava as duas); em "Privacidade e segurança", o
  que o canvas lê e o `docker ps`; "Por dentro" com os arquivos novos.
- A conferência: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `cargo test`, `cargo build --bin vl`, e o
  `pnpm build`; o canvas no modo de exemplo, nos dois temas e no liquid glass.
- De ponta a ponta no app de verdade, com dados de teste (`LAUNCHER_DADOS`), sem tocar no instalado: um
  mapa numa pasta de teste, o `vl arquitetura --validar` contra ele, o canvas abrindo pelo `vl arquitetura`.

- [ ] Commit: `docs: o mapa da arquitetura no README`.
