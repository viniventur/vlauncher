# Ver a arquitetura: o mapa de cada projeto, mantido pelo Claude

Desenho aprovado antes de implementar. Exemplos do texto: o vamos-a-praia (o app em React, a API Fastify, o
PostgreSQL, o Redis, a coleta de marés e três APIs de fora) e o subgrupo "loja", com o `loja-front` e a
`loja-api` em dois repositórios.

## O problema

São mais de trinta projetos no launcher, muitos feitos com o Claude Code, cada um com a sua arquitetura: o
front, a API, o banco, o cache, os jobs, as APIs de fora e onde cada coisa roda. Voltar a um projeto depois
de semanas é remontar tudo isso de cabeça, lendo o compose e o código. E um desenho feito à mão envelhece
na primeira mudança.

## O que entra

- **Ver arquitetura**: no painel do app, um botão abre um canvas em tela cheia com o mapa do projeto:
  cartões com ícone, nome e papel, zonas tracejadas (onde cada coisa roda) e setas.
- **O mapa mora no repositório**, em `docs/arquitetura.json`, versionado. Cada branch e cada worktree têm o
  seu, e ele entra no PR.
- **O Claude desenha e mantém o mapa**: uma skill nova (`vlauncher-arquitetura`), uma linha no CLAUDE.md do
  projeto e, de rede de segurança, o aviso de mapa velho, com o botão que abre o Claude Code com o pedido
  pronto.
- **Dinâmico**: as setas animadas, os fluxos passo a passo (a requisição andando pelos cartões, com uma
  legenda em cada passo) e o estado ao vivo (o que está rodando agora acende).
- **Subgrupo**: os mapas dos apps juntos num só, com as setas atravessando de um repositório para o outro.
- **`vl arquitetura`**: abre o canvas e confere o arquivo, para o Claude checar o que escreveu.

## O arquivo

`docs/arquitetura.json`, dentro da pasta do app (num monorepo, a subpasta do app), lido da pasta escolhida
em "Onde rodar": a worktree `feat/redis` mostra o mapa dela. JSON, sem dependência nova, com as chaves em
português e sem acento, como no `launcher.json`. O vlauncher só lê: quem escreve é o Claude.

O mapa do vamos-a-praia, inteiro:

```json
{
  "versao": 1,
  "nome": "Vamos à praia",
  "resumo": "A previsão do tempo e a tábua de marés do litoral, num app React com uma API Fastify.",
  "conferido": "2026-12-01",
  "entrada": "caddy",
  "zonas": [
    { "id": "aparelho", "nome": "Seu aparelho", "icone": "laptop" },
    { "id": "vps", "nome": "Na VPS, em Docker", "icone": "box" },
    { "id": "fontes", "nome": "Fontes de dados", "icone": "globe" }
  ],
  "componentes": [
    {
      "id": "navegador", "nome": "Navegador", "papel": "o app em React", "icone": "laptop",
      "zona": "aparelho", "coluna": 0, "linha": 0,
      "pastas": ["frontend"], "tecnologias": ["React 19", "Vite", "Leaflet"]
    },
    {
      "id": "caddy", "nome": "Caddy", "papel": "HTTPS e o domínio", "icone": "lock",
      "zona": "vps", "coluna": 1, "linha": 0
    },
    {
      "id": "nginx", "nome": "Nginx", "papel": "o app e o limite por IP", "icone": "gauge",
      "zona": "vps", "coluna": 2, "linha": 0,
      "pastas": ["frontend/nginx.conf"], "vivo": { "servico": "web", "porta": 8080 }
    },
    {
      "id": "redis", "nome": "Redis", "papel": "tempo por 1 h, mar por 3 h", "icone": "zap",
      "zona": "vps", "coluna": 1, "linha": 1,
      "pastas": ["backend/src/infra/cache"], "vivo": { "servico": "redis" }
    },
    {
      "id": "api", "nome": "API Fastify", "papel": "Node.js e TypeScript", "icone": "server",
      "zona": "vps", "coluna": 2, "linha": 1,
      "descricao": "As rotas de praias, previsão, maré do ano, viagem e surfe, validadas com zod.",
      "pastas": ["backend/src"], "tecnologias": ["Node 24", "Fastify 5", "zod"],
      "vivo": { "servico": "api", "porta": 3333 }
    },
    {
      "id": "postgres", "nome": "PostgreSQL", "papel": "PostGIS, praias e a maré do ano", "icone": "database",
      "zona": "vps", "coluna": 1, "linha": 2,
      "pastas": ["database"], "tecnologias": ["PostgreSQL 17", "PostGIS 3.5"], "vivo": { "servico": "db" }
    },
    {
      "id": "coleta", "nome": "Coleta de marés", "papel": "todo dia às 3h", "icone": "clock",
      "zona": "vps", "coluna": 2, "linha": 2,
      "pastas": ["backend/src/coleta"], "vivo": { "servico": "coleta-mares" }
    },
    {
      "id": "open-meteo", "nome": "Open-Meteo", "papel": "tempo, ondas e vento", "icone": "cloud-sun",
      "zona": "fontes", "coluna": 3, "linha": 0, "url": "https://open-meteo.com"
    },
    {
      "id": "nominatim", "nome": "Nominatim", "papel": "o nome do lugar", "icone": "map-pin",
      "zona": "fontes", "coluna": 3, "linha": 1, "url": "https://nominatim.org"
    },
    {
      "id": "tabua-mare", "nome": "Tábua de Maré API", "papel": "tabuamare.api.br", "icone": "anchor",
      "zona": "fontes", "coluna": 3, "linha": 2, "url": "https://tabuamare.api.br"
    }
  ],
  "ligacoes": [
    { "de": "navegador", "para": "caddy", "rotulo": "HTTPS" },
    { "de": "caddy", "para": "nginx" },
    { "de": "nginx", "para": "api", "rotulo": "/api" },
    { "de": "api", "para": "redis", "rotulo": "cache" },
    { "de": "api", "para": "postgres", "rotulo": "só leitura" },
    { "de": "api", "para": "open-meteo" },
    { "de": "api", "para": "nominatim" },
    { "de": "coleta", "para": "tabua-mare", "rotulo": "todo dia às 3h", "tracejada": true },
    { "de": "coleta", "para": "postgres", "rotulo": "grava a tábua" }
  ],
  "fluxos": [
    {
      "id": "previsao", "nome": "Ver a previsão de uma praia",
      "passos": [
        { "em": "navegador", "texto": "Você abre uma praia, e o app pede a previsão da semana." },
        { "em": "nginx", "texto": "Pelo Caddy, em HTTPS, o pedido chega ao Nginx, que confere o limite por IP." },
        { "em": "api", "texto": "A API junta o tempo e a maré da praia." },
        { "em": "redis", "texto": "O tempo fica no cache por 1 hora." },
        { "em": "open-meteo", "texto": "Sem cache, a API busca no Open-Meteo e guarda no Redis." },
        { "em": "postgres", "texto": "A maré do ano já está no banco." },
        { "em": "navegador", "texto": "A previsão volta ao app, com o veredito de cada dia." }
      ]
    },
    {
      "id": "mares", "nome": "Coletar a tábua de marés",
      "passos": [
        { "em": "coleta", "texto": "Todo dia às 3h, a coleta acorda." },
        { "em": "tabua-mare", "texto": "Pede a tábua dos portos de referência." },
        { "em": "postgres", "texto": "Grava a maré no banco, com um usuário que só grava a tábua." }
      ]
    }
  ]
}
```

### Os campos

O mapa:

| Campo | O que é |
| --- | --- |
| `versao` | `1`. Obrigatório. |
| `nome` | O nome do sistema. Sem ele, vale o nome do app. |
| `resumo` | Uma frase, no cabeçalho do canvas. |
| `conferido` | O dia (`AAAA-MM-DD`) em que o Claude conferiu o mapa com o código. |
| `entrada` | O componente onde chega quem vem de outro repositório (ver Subgrupos). |
| `zonas`, `componentes`, `ligacoes`, `fluxos` | As listas abaixo. Só `componentes` é obrigatória. |

Uma zona: `id`, `nome` e, opcional, `icone`. Ela é o retângulo em volta dos componentes dela.

Um componente:

| Campo | O que é |
| --- | --- |
| `id` | Estável: as ligações, os fluxos e o mapa juntado dependem dele. Obrigatório. |
| `nome` | O título do cartão. Obrigatório. |
| `papel` | O subtítulo, curto ("o app e o limite por IP"). |
| `icone` | Um da lista abaixo. Um desconhecido vira `box`. |
| `zona` | O id da zona. Sem ela (ou com uma que não existe), o cartão fica solto. |
| `coluna`, `linha` | A célula na grade do mapa inteiro, a partir de 0. Sem elas, ver abaixo da tabela. |
| `descricao`, `tecnologias`, `pastas`, `url` | Só no detalhe do cartão. `pastas` aceita arquivos, relativos à pasta do app (sem a unidade, sem `/` ou `\` no começo e sem `..`: o que sairia dela não abre). |
| `vivo` | `servico` (o nome do serviço no docker compose) e `porta` (onde ele escuta na máquina). Os dois opcionais. |
| `repositorio` | Faz do cartão o mapa de outro repositório (ver Subgrupos). |

Um cartão sem `coluna` e `linha`, ou que caiu numa célula já ocupada, vai para a primeira coluna da zona
dele, logo abaixo do último cartão dela. Numa zona sem nenhum cartão posicionado (ou sem zona), vai para a
coluna seguinte à última usada no mapa, a partir da linha 0, e os seguintes descem por ela.

Uma ligação:

| Campo | O que é |
| --- | --- |
| `de`, `para` | A seta sai de quem chama e aponta para quem é chamado. Obrigatórios. |
| `rotulo` | Curto, numa pílula no meio da seta: até uns 14 caracteres, e no máximo 24 (duas linhas no vão entre as colunas). O detalhe vai na `descricao` do cartão. |
| `tracejada` | O que não é uma chamada direta: um job agendado, uma fila, uma replicação. |

Um fluxo: `id`, `nome` (o do menu) e `passos`. Cada passo tem `em` (o componente aonde a requisição chega),
`texto` (o que acontece ali) e, opcional, `segue` (ver Subgrupos). Entre um passo e o seguinte, o caminho
sai das ligações: o mais curto, andando nos dois sentidos, e no empate vale a ordem das ligações no arquivo.
Andar contra a seta é a resposta voltando. Assim o fluxo não precisa listar cada salto: no exemplo, o passo
do Nginx passa pelo Caddy sozinho.

### Os ícones

Do Lucide, que já está no vlauncher, pelo nome. Só esses entram no pacote, importados um a um. A skill traz
a mesma lista, e um teste confere que as duas não se separam:

- Quem usa: `user`, `users`, `laptop`, `smartphone`, `monitor`
- Borda e rede: `globe`, `cloud`, `lock`, `shield`, `gauge`, `network`, `route`
- Aplicação: `server`, `app-window`, `code`, `cpu`, `box`, `container`, `layers`, `workflow`, `bot`, `brain`
- Dados: `database`, `hard-drive`, `zap`, `archive`, `folder`, `file-text`, `image`, `search`
- Mensagens e tempo: `mail`, `message-square`, `send`, `bell`, `webhook`, `inbox`, `clock`, `calendar`
- Domínio: `credit-card`, `chart-line`, `map-pin`, `anchor`, `cloud-sun`, `key`, `git-branch`, `rocket`

### O que o vlauncher confere

Erros (a parte com erro fica de fora do desenho):

- o JSON que não abre, com a linha e a coluna;
- `versao` ausente, que não é um inteiro a partir de 1 (o 0, a negativa, a fracionária), ou maior que a que o
  vlauncher conhece;
- a lista `componentes` que falta ou não é uma lista;
- um componente sem `id` ou sem `nome`, e um `id` repetido (vale o primeiro);
- uma ligação ou um passo que cita um componente que não existe.

Avisos (desenha mesmo assim):

- `zonas`, `ligacoes`, `fluxos`, `passos`, `tecnologias` ou `pastas` que existem mas não são uma lista (ficam
  de fora; o fluxo com os `passos` assim também);
- um componente só com a `coluna` ou só com a `linha` (é posto como um cartão sem as duas);
- dois cartões na mesma célula (o segundo é posto como um cartão sem coluna e linha);
- zonas que se sobrepõem;
- um ícone desconhecido (no componente ou na zona), uma zona que não existe;
- a `porta` do `vivo` que não é um número inteiro de 1 a 65535 (`"3333"`, em texto, também), ignorada;
- uma pasta fora da pasta do app (com a unidade, a barra no começo ou o `..`), que a gaveta não abre;
- um `rotulo` com mais de 24 caracteres, que não cabe na pílula (ela corta o resto, com as reticências);
- um passo sem caminho pelas ligações (vira uma linha tracejada provisória);
- uma `entrada` que não existe e, no mapa juntado do subgrupo, um `segue` que não acha o fluxo no outro mapa.

Um `repositorio` que não casa com nenhum app do subgrupo não tem aviso: pode ser um repositório de fora, e ele
continua como o cartão tracejado. A skill pede para conferir o nome da pasta.

## O canvas

### Onde abre

- No painel do app: o botão **Arquitetura**, entre os atalhos (VS Code, Terminal, Claude Code, Pasta).
- No painel do subgrupo: **Arquitetura** no cabeçalho, com o mapa juntado.
- Na busca (Ctrl+K): "Arquitetura de vamos-a-praia", e o mesmo para um subgrupo.
- Pelo `vl arquitetura [app]`.

Ocupa a janela inteira, por cima da galeria e do painel. O Esc fecha o que estiver por cima (a gaveta, o
modo fluxo, o canvas) e volta ao painel de onde ele veio. O código do canvas, com o React Flow
(`@xyflow/react`), carrega só na primeira vez que ele abre, como o modo de exemplo.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ [capa] vamos-a-praia · main      Fluxos ▾   Atualizar com o Claude Code  ✕ │
│        docs/arquitetura.json · atualizado há 3 dias                        │
│  ┌┈ Seu aparelho ┈┐   ┌┈ Na VPS, em Docker ┈┈┈┈┈┈┈┈┈┈┈┐   ┌┈ Fontes ┈┈┈┈┈┐ │
│  ┆ ▣ Navegador   →┆   ┆ ▣ Caddy    →  ▣ Nginx ●       ┆   ┆ ▣ Open-Meteo ┆ │
│  ┆                ┆   ┆ ▣ Redis ● ←  ▣ API ●        → ┆   ┆ ▣ Nominatim  ┆ │
│  ┆                ┆   ┆ ▣ Postgres ● ← ▣ Coleta ●   → ┆   ┆ ▣ Tábua Maré ┆ │
│  └┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┘   └┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┘   └┈┈┈┈┈┈┈┈┈┈┈┈┈┈┘ │
│                                                              [+] [−] [⤢]   │
│  2 de 7 · Pelo Caddy, em HTTPS, o pedido chega ao Nginx…   ◀  ⏸  ▶   ✕    │
└──────────────────────────────────────────────────────────────────────────┘
```

### Cabeçalho

A capa pequena, o nome e onde: a branch da pasta escolhida ("main", "feat/redis"). Embaixo, o `resumo` e
"atualizado há 3 dias" (a data do último commit do arquivo ou, antes do commit, a da modificação). À
direita: **Fluxos ▾**, **Atualizar com o Claude Code**, **Abrir o arquivo** (no VS Code) e fechar. Os
avisos (o mapa velho, os problemas do arquivo, o Docker fora do ar) entram numa faixa logo abaixo.

### Desenho

- A estrutura da imagem de referência, com as cores do vlauncher, no escuro, no claro e no liquid glass: o
  cartão na superfície elevada, o ícone num ladrilho, o nome na Source Serif e o papel embaixo; as zonas
  tracejadas, com a pílula do nome (o ícone e o nome) na borda de cima; o fundo pontilhado.
- A grade: cartões de 260 × 96 px, 96 px entre as colunas (cabe o rótulo da seta) e 64 px entre as
  linhas; a zona tem 24 px de folga em volta dos cartões. São os valores de partida, para ajustar no olho.
- As setas são ortogonais, com os cantos arredondados, e o rótulo vai numa pílula no meio. O lado de saída
  depende da posição: o alvo à direita, a seta sai pela direita e entra pela esquerda; na mesma coluna,
  desce (ou sobe).
- A pílula do rótulo fica por cima das setas, das zonas e dos cartões, com o fundo opaco, e tem até 88 px
  (o vão menos uma folga): o rótulo longo vai para a segunda linha e, passando dela, termina nas reticências,
  com o texto inteiro na dica do mouse. Quando duas pílulas se encostam, a segunda anda ao longo da própria
  seta (no trecho de pé, para cima ou para baixo; na seta deitada, pelo vão) até ficar livre; sem lugar na
  seta, fica onde está.
- Arrastar o fundo move, a roda do mouse dá zoom no ponteiro e o duplo clique enquadra o mapa; os botões
  +, − e enquadrar ficam no canto. Ao abrir, o mapa vem inteiro na tela. Os cartões ficam no lugar: a
  disposição é do arquivo.
- O cartão de outro repositório é tracejado, com "↗ em loja-api"; clicar nele abre o mapa daquele app.

### Setas animadas

Pontinhos andam devagar no sentido de cada seta; na tracejada, anda o próprio traço. Passar o mouse num
cartão destaca as setas dele e esmaece as outras. Com as animações desligadas no Windows
(`prefers-reduced-motion`), tudo fica parado.

### Detalhe do cartão

Clicar num cartão abre uma gaveta à direita, dentro do canvas:

- o ícone, o nome, o papel, a descrição e as tecnologias;
- as pastas, cada uma com "Abrir no VS Code", na worktree escolhida (a que sairia da pasta do app fica
  desabilitada, com o motivo na dica). O núcleo roda o `code.cmd` do PATH direto, com o caminho como um
  argumento só, e confere que ele existe; sem o `code.cmd`, cai no `cmd /C code` e recusa o caminho com um
  caractere que o cmd leria (as aspas, `%!&|<>^` e a quebra de linha);
- o estado ao vivo, e a porta com o endereço (`http://localhost:3333`) quando ele está no ar;
- o `url` de um serviço de fora, para abrir no navegador;
- quem ele chama e quem o chama (clicar num nome seleciona aquele cartão);
- os fluxos que passam por ele, cada um com o ▶.

Clicar no fundo ou o Esc fecha a gaveta.

### Fluxos passo a passo

- O menu **Fluxos** lista os fluxos do mapa. Escolher um entra no modo fluxo: o resto do mapa esmaece, uma
  bolinha ciano percorre o caminho até o componente do passo, o cartão dele acende e a legenda aparece na
  barra de baixo ("2 de 7 · …"), com ◀, ⏸ ou ▶, ▶ e ✕.
- Avança sozinho: meio segundo por seta na viagem, e o passo fica na tela uns 2,5 s mais o tempo de ler a
  legenda. A barra de espaço pausa, as setas do teclado andam um passo, o mouse sobre a barra segura o
  passo e o Esc sai. No fim, para no último passo, com "Ver de novo".
- Contra a seta, a bolinha anda ao contrário: é a resposta voltando. Sem caminho entre dois passos, a
  bolinha vai por uma linha tracejada provisória.
- Com as animações desligadas, sem a viagem: o cartão do passo acende direto.

## Ao vivo

Um componente com `vivo` ganha um ponto no cartão:

| Ponto | Quando |
| --- | --- |
| ciano pulsando (rodando) | uma execução do app, na pasta escolhida, escuta na `porta`; ou o contêiner do `servico` está rodando, sem healthcheck ou saudável |
| âmbar (subindo) | o contêiner está rodando, com o healthcheck ainda em "starting" |
| vermelho (com falha) | o healthcheck falhou, ou o contêiner está reiniciando |
| vazio (parado) | nada disso |

- **A porta** vem do monitor, que já mede as portas de cada execução de 2 em 2 s.
- **O contêiner**: os contêineres não ficam na árvore de processos do app, então, com o canvas aberto e o
  mapa tendo algum `servico`, o vlauncher pergunta ao Docker, de 3 em 3 s, pelos contêineres do compose (o
  `docker ps -a` com as etiquetas `com.docker.compose.project.working_dir` e `com.docker.compose.service`,
  sem os do `docker compose run`, com o filtro `label=com.docker.compose.oneoff=False`). Valem os contêineres
  cuja pasta é a escolhida em "Onde rodar", comparada sem diferenciar maiúsculas e barras; com mais de um do
  mesmo serviço (o `--scale`, um que ficou parado de uma subida antiga), vale o melhor estado entre eles.
  Isso pega também o que subiu com `-d` e continuou no ar depois que a variação acabou (o `docker compose up
  -d db redis && cd backend && pnpm dev`).
- Quando as duas fontes dizem coisas diferentes, vale a melhor: rodando ganha de subindo, que ganha de com
  falha, que ganha de parado.
- Sem `vivo` (o navegador, o Open-Meteo), sem ponto. Com o Docker fechado ou sem o Docker, um componente
  com `servico` fica sem ponto, a não ser que a porta diga que ele está rodando, e a faixa diz "Docker fora
  do ar: sem o estado dos contêineres".
- **A seta acende** (ciano) quando pelo menos uma ponta está rodando e nenhuma está parada ou com falha; as
  pontas sem ponto (sem `vivo`, ou sem resposta do Docker) não contam. A API rodando acende a seta até o
  Open-Meteo.
- O canvas só mostra: rodar e parar continuam no painel.

## Subgrupos: os mapas juntos

O **Arquitetura** do painel do subgrupo abre um mapa só, com os mapas dos apps dele. Cada app entra com o
mapa da pasta dele em "Onde rodar" (a worktree de cada um continua independente).

- **Disposição**: cada mapa vira um quadro com a capa pequena e o nome do app ("loja-front · feat/checkout"),
  de borda fina e contínua, para não se confundir com as zonas tracejadas de dentro. Os quadros ficam lado a
  lado, alinhados por cima, cada um com a sua grade, deslocada para depois do anterior com uma coluna de
  folga. A ordem: quem aponta para outro repositório vem antes dele (o front à esquerda da API, no sentido
  da requisição); sem referência entre eles (ou num ciclo), a ordem do subgrupo.
- **Os ids** valem dentro de cada mapa; no mapa juntado, cada um leva o app na frente, e dois mapas podem ter
  um `api` sem conflito.
- **As referências se resolvem**: o cartão com `"repositorio": "loja-api"` some, e as setas que chegavam
  nele passam a chegar na `entrada` do mapa da `loja-api`, atravessando de um quadro para o outro. Sem
  `entrada`, a seta chega na borda do quadro, e entra um aviso. O `repositorio` casa com o app cuja pasta
  principal tem esse nome (ou, senão, com o app desse nome), sem diferenciar maiúsculas: primeiro entre os
  apps do subgrupo, depois no launcher inteiro. Um repositório de fora do subgrupo continua como cartão
  tracejado.
- **Fluxos**: o menu lista os fluxos de todos os mapas, com o nome do app na frente. No mapa juntado, um
  passo com `segue` dá lugar aos passos do fluxo citado, no mapa do outro repositório; depois deles, o fluxo
  continua. No mapa de um app sozinho, o `segue` não entra: a bolinha para no cartão de referência e a
  legenda ganha "continua no mapa da loja-api". Um `segue` que volta para um fluxo que já está sendo
  expandido para ali, com um aviso.
- **Ao vivo**: cada quadro usa as execuções e os contêineres do seu app, na pasta dele. Uma pergunta ao
  Docker serve a todos.
- **App sem mapa**: o quadro aparece vazio, com "loja-front ainda não tem mapa" e **Gerar com o Claude Code**.
- Componentes repetidos nos dois mapas (os dois desenham o mesmo Postgres) continuam separados.

Exemplo (trechos). No `loja-front`:

```json
{
  "versao": 1,
  "componentes": [
    { "id": "navegador", "nome": "Navegador", "papel": "a loja em React", "icone": "laptop", "coluna": 0, "linha": 0 },
    { "id": "api", "nome": "loja-api", "papel": "a API, no outro repositório", "icone": "server",
      "coluna": 1, "linha": 0, "repositorio": "loja-api" }
  ],
  "ligacoes": [{ "de": "navegador", "para": "api", "rotulo": "/api" }],
  "fluxos": [{
    "id": "comprar", "nome": "Fechar a compra",
    "passos": [
      { "em": "navegador", "texto": "Você confirma o carrinho." },
      { "em": "api", "texto": "O pedido vai para a API.", "segue": "criar-pedido" },
      { "em": "navegador", "texto": "A tela de obrigado mostra o número do pedido." }
    ]
  }]
}
```

Na `loja-api`, `"entrada": "nginx"` e o fluxo `criar-pedido` (Nginx, API, Postgres). No mapa juntado, o
"Fechar a compra" anda pelo navegador, pelos três passos do `criar-pedido` e volta ao navegador.

## A IA mantém o mapa

### A skill vlauncher-arquitetura

Uma skill separada da `vlauncher`: o Claude só abre uma skill quando a descrição dela combina com a tarefa, e
"pôr um cache Redis" não combina com "subir um servidor". Fica em `claude-code/vlauncher-arquitetura/SKILL.md`,
e o `vl instalar-skill` grava as duas, com o caminho do `vl`, no mesmo lugar de hoje.

A descrição: desenha e mantém em dia o mapa da arquitetura de um projeto (`docs/arquitetura.json`), que o
vlauncher mostra num canvas. Usar ao criar o mapa, quando o usuário pedir para ver, desenhar ou atualizar a
arquitetura, e sempre que uma mudança mexer nela: um serviço, banco, cache, fila, worker ou job novo ou
removido, uma API de fora, o proxy, o deploy, o docker compose, uma porta, o caminho de uma requisição.

O corpo:

- **O formato**: o desta seção "O arquivo", com o exemplo e a lista de ícones.
- **Como desenhar**: ler o compose, os Dockerfile, o README, o `.env.example` e as entradas do código antes
  de escrever; as zonas são onde cada coisa roda (o aparelho de quem usa, a máquina, a VPS ou a nuvem, os
  serviços de fora); a grade vai da esquerda para a direita, no sentido da requisição (quem usa, a borda, o
  app, os dados), com os serviços de fora à direita; nomes curtos, o papel em poucas palavras; de dois a
  quatro fluxos, os caminhos principais, com legendas de uma frase.
- **O `vivo`**: o `servico` é o nome no compose de desenvolvimento; a `porta`, a do desenvolvimento.
- **Outro repositório**: o `repositorio`, a `entrada` e o `segue`.
- **As regras**: atualizar o mapa no mesmo commit da mudança; manter os ids; não inventar o que não está no
  código; conferir com `vl arquitetura --validar`; ao conferir sem achar mudança, só atualizar o `conferido`;
  ao criar o mapa, a linha no CLAUDE.md. Para mostrar ao usuário, `vl arquitetura` abre o canvas.

### A linha no CLAUDE.md

Ao criar o mapa, o Claude acrescenta ao CLAUDE.md do projeto (e o cria, se não houver):

> A arquitetura deste projeto está desenhada em `docs/arquitetura.json`, o mapa que o vlauncher mostra.
> Quando uma mudança mexer na arquitetura (serviço, banco, cache, fila, job, API de fora, proxy, deploy,
> portas), atualize o mapa no mesmo commit, seguindo a skill `vlauncher-arquitetura`.

O CLAUDE.md entra em toda sessão naquela pasta: vale mesmo quando a skill não vem à lembrança, e vale para
outra pessoa ou outro agente no repositório.

### Gerar, atualizar e corrigir com o Claude Code

- Sem mapa, o canvas mostra "Este projeto ainda não tem o mapa da arquitetura" e **Gerar com o Claude Code**.
  Com mapa, o cabeçalho tem **Atualizar com o Claude Code**; com problemas no arquivo, a faixa tem
  **Corrigir com o Claude Code**.
- Os três abrem o Claude Code na pasta escolhida, com a escolha da conta (o mesmo menu do botão do painel), e
  o pedido já escrito:
  - gerar: "Crie o mapa da arquitetura deste projeto em docs/arquitetura.json, seguindo a skill
    vlauncher-arquitetura, e acrescente ao CLAUDE.md a linha que pede para mantê-lo em dia.";
  - atualizar: "Confira o docs/arquitetura.json com o código, seguindo a skill vlauncher-arquitetura, e
    atualize o que mudou." Com o aviso de mapa velho, a frase leva os arquivos que mudaram;
  - corrigir: "O docs/arquitetura.json tem estes problemas: … Corrija seguindo a skill vlauncher-arquitetura."
    Vão os 10 primeiros problemas (e "e mais N"), cada um com até uns 200 caracteres, e o que veio do arquivo
    (os ids e os nomes) entre aspas simples, como citação;
  - Todos terminam com "Se a skill não estiver disponível, instale com `<vl> instalar-skill` e leia o
    SKILL.md dela.", com o caminho do `vl`. Rodado de dentro da sessão, ele grava na pasta da conta certa
    (a `CLAUDE_CONFIG_DIR` da sessão).
- O `abrir_claude` ganha o pedido, opcional, passado como argumento ao comando da conta (`claude "…"` abre a
  sessão com ele). O texto é montado pelo vlauncher, entre aspas simples do PowerShell, com as aspas e o
  `;` escapados (o Windows Terminal lê o `;` como separador dos comandos dele). Uma conta cujo comando é uma
  função do perfil precisa repassar os argumentos (`@args`, como no exemplo do README).

### O aviso de mapa velho

Pelo git da pasta escolhida, sem rede:

- A base é o último commit que mexeu no `docs/arquitetura.json`. Se o arquivo tem mudanças ainda não
  commitadas, o mapa está sendo editado, e não há aviso.
- O aviso aparece quando, depois da base (nos commits seguintes ou no que ainda não foi commitado), mudou no
  repositório algum arquivo de infraestrutura: os `docker-compose*`/`compose*` (`.yml` e `.yaml`), os
  `Dockerfile*`, as configurações do Nginx e do Caddy, os workflows em `.github/workflows`, o `.env.example`,
  o Terraform (`*.tf`) e os manifestos de deploy (`fly.toml`, `vercel.json`, `netlify.toml`, `render.yaml`,
  `Procfile`). Os manifestos de dependências ficam de fora: mudam demais e o aviso viraria ruído.
- A faixa: "Pode estar desatualizado: docker-compose.yml e .env.example mudaram depois do mapa.", com
  **Atualizar com o Claude Code** e um × que esconde o aviso até o vlauncher reabrir.
- O Claude, ao conferir sem achar mudança, atualiza o `conferido`; o commit dele vira a base nova e o aviso
  some sem o vlauncher guardar nada.
- Sem git na pasta, sem aviso. Também sem aviso quando um `git` não termina em uns 5 s (um disco de rede, um
  repositório enorme): cada um tem esse limite, e o que passa dele é encerrado. Os `git` rodam com o
  `GIT_OPTIONAL_LOCKS=0`, como o git de fundo do VS Code: o `status` encerrado não deixa o `.git/index.lock`.

### vl arquitetura

| Comando | O que faz |
| --- | --- |
| `vl arquitetura [app]` | Traz o vlauncher com o canvas do app ou do subgrupo aberto |
| `vl arquitetura --validar [app]` | Confere o mapa, sem abrir nada, e responde com os problemas |

- Sem o nome, vale o app da pasta atual, na worktree em que ela está, como no `vl rodar`. Fora de um app do
  launcher, o `--validar` confere o `docs/arquitetura.json` da pasta atual.
- O `--validar` responde "ok: 10 componentes, 9 ligações, 2 fluxos" ou a lista de problemas, e sai com
  código 1 só quando há erro (aviso não). Com o nome de um subgrupo, confere os mapas de todos os apps e as
  referências entre eles. O `--json` vale como nos outros comandos.
- Quem confere é a interface, com a mesma função do canvas: o `vl` manda o pedido pelo canal de hoje, a
  interface lê o arquivo pelo núcleo e responde. Com o vlauncher fechado, o `vl` o abre na bandeja, como no
  `rodar`.

## Casos de borda

- **Sem arquivo**: o canvas com "Gerar com o Claude Code".
- **O JSON quebrado**: se o canvas já mostrava o mapa (o Claude no meio de uma edição), ele continua com a
  última versão boa, e a faixa diz "O arquivo tem um erro na linha 42: mostrando a última versão boa". Se
  nunca houve versão boa, o erro e **Corrigir com o Claude Code**.
- **Recarrega sozinho**: com o canvas aberto, o vlauncher olha a data de modificação do arquivo de 2 em 2 s
  e redesenha sem perder o zoom nem o cartão escolhido. O Claude atualiza e o mapa muda na hora.
- **O arquivo grande demais** (mais de 1 MB): recusado, com o aviso.
- **A pasta escolhida sumiu** (a worktree apagada): o aviso de pasta que não existe, como no painel.
- **Uma `versao` mais nova**: "Este mapa é de um vlauncher mais novo", e o canvas tenta desenhar o que
  conhece.
- **O launcher.json** não muda: nada da arquitetura é guardado nele.

## Onde mora no código

- `src/lib/arquitetura/`, funções puras com testes: o formato (os tipos), conferir, a grade (as posições, as
  zonas e os lados das setas), juntar (o subgrupo), os fluxos (os caminhos e o `segue`), o ao vivo (o estado
  de cada componente e de cada seta), os ícones e os pedidos ao Claude Code.
- `src/components/arquitetura/`: o canvas (carregado sob demanda), o cartão, a zona, o quadro do app, a seta
  animada, a gaveta, a barra do fluxo e a faixa de avisos.
- `src/lib/ui.ts`: a arquitetura aberta (`{ tipo: 'app' | 'subgrupo'; id }`), por cima do painel.
- `src/lib/canal.ts` e `src-tauri/src/bin/vl.rs`: o comando `arquitetura`.
- `src-tauri/src/arquitetura.rs`: ler o arquivo (só o `docs/arquitetura.json` dentro da pasta dada, com a
  data de modificação, até 1 MB), a situação pelo git e os contêineres pelo `docker ps`.
- `src-tauri/src/sistema.rs`: o `abrir_claude` com o pedido.
- `claude-code/vlauncher-arquitetura/SKILL.md`, e o `vl instalar-skill` gravando as duas skills.
- `src/lib/exemplo.ts`: mapas para os apps do modo de exemplo (um app sozinho e o subgrupo da loja, com
  referência e `segue`) e um estado ao vivo de mentira.
- README: a seção do mapa da arquitetura, com as capturas nos dois temas; o `vl arquitetura` na tabela; a
  skill nova; e, em Privacidade e segurança, que o canvas lê o `docs/arquitetura.json` e, aberto, pergunta
  ao Docker da máquina pelos contêineres.

## Testes

- As funções puras (vitest): conferir (cada erro e cada aviso), a grade (as células, as zonas, a célula
  livre, os lados das setas), juntar (a ordem pelos repositórios, os ids com o app na frente, a referência
  trocada pela `entrada`, a falta da `entrada`), os fluxos (o caminho mais curto nos dois sentidos, o empate
  pela ordem, o passo sem caminho, o `segue` expandido e o ciclo cortado), o ao vivo (a porta, o contêiner,
  a melhor das duas fontes, a seta acesa) e os pedidos (as aspas e o `;`).
- Rust: o `docker ps` lido (as etiquetas, o estado, o healthcheck, a pasta comparada sem maiúsculas e
  barras), a situação pelo git (a base, os arquivos de infraestrutura depois dela, o arquivo sendo editado)
  e o `vl arquitetura` nas opções.
- Modo de exemplo (`pnpm dev`): o canvas no navegador, os fluxos, o ao vivo e as capturas nos dois temas.
- De ponta a ponta, com dados de teste (`LAUNCHER_DADOS`): o mapa do vamos-a-praia numa cópia, o ao vivo com
  o docker compose de pé e com a variação "api (dev)", o Claude atualizando o arquivo com o canvas aberto, o
  aviso de mapa velho depois de mexer no compose, e o subgrupo com cada app numa worktree diferente.

## Fora do escopo

- O visual isométrico, com os blocos em perspectiva.
- Arrastar os cartões e editar o mapa pelo canvas.
- O layout automático.
- Rodar e parar pelo canvas.
- Juntar os componentes repetidos entre os mapas de um subgrupo.
- Exportar o mapa como imagem ou como Mermaid.
- Comparar o mapa de duas branches.
- Um gancho (hook) do Claude Code que lembra de atualizar o mapa.
