// Os mapas de mentira do modo de exemplo (o `pnpm dev` no navegador, src/lib/exemplo.ts): o front da loja e
// a API de pagamentos, os apps fictícios do subgrupo "loja", e o painel de administração, com problemas no
// arquivo (para a faixa de avisos). Ficam aqui, longe do window, para o teste.
import type { Mapa } from './formato'

// O front: a loja em React, entregue por uma CDN, que cobra pela API do outro repositório.
export const MAPA_DA_LOJA: Mapa = {
  versao: 1,
  nome: 'Loja online',
  resumo: 'A loja em React, entregue por uma CDN, que cobra os pedidos pela API de pagamentos.',
  conferido: '2026-11-29',
  zonas: [
    { id: 'aparelho', nome: 'Seu aparelho', icone: 'laptop' },
    { id: 'nuvem', nome: 'Na nuvem', icone: 'cloud' },
  ],
  componentes: [
    {
      id: 'navegador',
      nome: 'Navegador',
      papel: 'onde você compra',
      icone: 'laptop',
      zona: 'aparelho',
      coluna: 0,
      linha: 1,
    },
    {
      id: 'cdn',
      nome: 'CDN',
      papel: 'as páginas e as fotos, perto de você',
      icone: 'globe',
      zona: 'nuvem',
      coluna: 1,
      linha: 0,
    },
    {
      id: 'app',
      nome: 'App em React',
      papel: 'a vitrine, o carrinho e o checkout',
      icone: 'app-window',
      zona: 'nuvem',
      coluna: 2,
      linha: 0,
      descricao: 'O build da loja, que a CDN guarda; no navegador, ele fala com a API de pagamentos.',
      tecnologias: ['React 19', 'Vite', 'TypeScript'],
      pastas: ['src', 'public'],
      vivo: { porta: 8080 },
    },
    {
      id: 'pagamentos',
      nome: 'API de pagamentos',
      papel: 'cobra o pedido, no outro repositório',
      icone: 'server',
      coluna: 1,
      linha: 1,
      repositorio: 'api-pagamentos',
    },
  ],
  ligacoes: [
    { de: 'navegador', para: 'cdn', rotulo: 'HTTPS' },
    { de: 'cdn', para: 'app', rotulo: 'origem' },
    { de: 'navegador', para: 'pagamentos', rotulo: '/pagamentos' },
  ],
  fluxos: [
    {
      id: 'abrir',
      nome: 'Abrir a loja',
      passos: [
        { em: 'navegador', texto: 'Você abre a loja no navegador.' },
        { em: 'cdn', texto: 'A CDN entrega as páginas e as fotos que já tem.' },
        { em: 'app', texto: 'O que falta, ela busca no app e guarda para a próxima visita.' },
        { em: 'navegador', texto: 'A vitrine aparece, pronta para comprar.' },
      ],
    },
    {
      id: 'comprar',
      nome: 'Fechar a compra',
      passos: [
        { em: 'navegador', texto: 'Você confirma o carrinho e escolhe pagar no cartão ou no Pix.' },
        { em: 'pagamentos', texto: 'A loja pede a cobrança à API de pagamentos.', segue: 'cobrar' },
        { em: 'navegador', texto: 'A tela de obrigado mostra o número do pedido.' },
      ],
    },
  ],
}

// A API: o Nginx na entrada, os dados e a fila no docker compose, e o gateway de pagamento de fora.
export const MAPA_DA_API: Mapa = {
  versao: 1,
  nome: 'API de pagamentos',
  resumo: 'Cobra, estorna e consulta os pagamentos da loja, no cartão ou no Pix, por um gateway de fora.',
  conferido: '2026-11-28',
  entrada: 'nginx',
  zonas: [
    { id: 'servidor', nome: 'No servidor, em Docker', icone: 'container' },
    { id: 'fora', nome: 'Serviços de fora', icone: 'globe' },
  ],
  componentes: [
    {
      id: 'nginx',
      nome: 'Nginx',
      papel: 'HTTPS e o limite por IP',
      icone: 'shield',
      zona: 'servidor',
      coluna: 0,
      linha: 1,
      pastas: ['nginx/nginx.conf'],
    },
    {
      id: 'redis',
      nome: 'Redis',
      papel: 'a idempotência e o status recente',
      icone: 'zap',
      zona: 'servidor',
      coluna: 1,
      linha: 0,
      pastas: ['src/cache'],
      vivo: { servico: 'redis' },
    },
    {
      id: 'api',
      nome: 'API',
      papel: 'as rotas de cobrança e estorno',
      icone: 'server',
      zona: 'servidor',
      coluna: 1,
      linha: 1,
      descricao: 'Valida cada pedido com zod; a chave de idempotência evita cobrar duas vezes.',
      tecnologias: ['Node 24', 'Fastify 5', 'zod'],
      pastas: ['src'],
      vivo: { porta: 3000 },
    },
    {
      id: 'postgres',
      nome: 'PostgreSQL',
      papel: 'os pagamentos e os estornos',
      icone: 'database',
      zona: 'servidor',
      coluna: 1,
      linha: 2,
      tecnologias: ['PostgreSQL 17'],
      pastas: ['src/banco', 'migracoes'],
      vivo: { servico: 'db' },
    },
    {
      id: 'fila',
      nome: 'Fila de estornos',
      papel: 'o worker que devolve o dinheiro',
      icone: 'inbox',
      zona: 'servidor',
      coluna: 2,
      linha: 2,
      descricao: 'Pede os estornos ao gateway, um de cada vez, e tenta de novo quando ele falha.',
      pastas: ['src/fila'],
      vivo: { servico: 'fila' },
    },
    {
      id: 'gateway',
      nome: 'Gateway de pagamento',
      papel: 'cartão e Pix',
      icone: 'credit-card',
      zona: 'fora',
      coluna: 3,
      linha: 1,
      url: 'https://gateway.example.com',
    },
  ],
  ligacoes: [
    { de: 'nginx', para: 'api', rotulo: '/pagamentos' },
    { de: 'api', para: 'redis', rotulo: 'idempotência' },
    { de: 'api', para: 'postgres' },
    { de: 'api', para: 'gateway', rotulo: 'cobra' },
    { de: 'api', para: 'fila', rotulo: 'estornos', tracejada: true },
    { de: 'fila', para: 'gateway', rotulo: 'estorna' },
    // Os dois rótulos mais longos: o da fila sobe pelo vão por onde a seta dos estornos desce, e o do webhook fica
    // na mesma linha da cobrança. O canvas os quebra em duas linhas, por cima das setas, e afasta o que se encosta.
    { de: 'fila', para: 'redis', rotulo: 'status do estorno' },
    { de: 'gateway', para: 'api', rotulo: 'avisa por webhook' },
  ],
  fluxos: [
    {
      id: 'cobrar',
      nome: 'Cobrar um pedido',
      passos: [
        { em: 'nginx', texto: 'A cobrança chega pelo Nginx, em HTTPS, que confere o limite por IP.' },
        { em: 'api', texto: 'A API valida o pedido e a chave de idempotência.' },
        { em: 'redis', texto: 'Se a mesma cobrança já veio, a resposta guardada volta na hora.' },
        { em: 'gateway', texto: 'Senão, a API cobra no gateway, no cartão ou no Pix.' },
        { em: 'postgres', texto: 'O pagamento fica gravado com o status que o gateway deu.' },
      ],
    },
    {
      id: 'estornar',
      nome: 'Estornar um pagamento',
      passos: [
        { em: 'nginx', texto: 'O pedido de estorno chega pelo Nginx.' },
        { em: 'api', texto: 'A API confere se o pagamento ainda pode voltar.' },
        { em: 'postgres', texto: 'Marca o pagamento como em estorno.' },
        { em: 'fila', texto: 'O estorno entra na fila, e a resposta não espera o gateway.' },
        { em: 'gateway', texto: 'O worker pede o estorno ao gateway e tenta de novo se ele falhar.' },
      ],
    },
    {
      id: 'consultar',
      nome: 'Consultar um pagamento',
      passos: [
        { em: 'nginx', texto: 'A loja pergunta como está um pagamento.' },
        { em: 'api', texto: 'A API procura primeiro no cache.' },
        { em: 'redis', texto: 'O status recente fica no Redis por um minuto.' },
        { em: 'postgres', texto: 'Sem cache, a API lê no banco.' },
        { em: 'nginx', texto: 'A resposta volta para a loja.' },
      ],
    },
  ],
}

// O painel de administração, com dois problemas para a faixa de avisos do canvas: a API exporta para um componente
// que não existe (um erro: a seta fica de fora) e o painel usa um ícone fora da lista (um aviso: vai para a caixa).
export const MAPA_DO_PAINEL: Mapa = {
  versao: 1,
  nome: 'Painel de administração',
  resumo: 'Onde a equipe acompanha os pedidos e os clientes, com uma API própria lendo a réplica do banco.',
  conferido: '2026-11-25',
  zonas: [
    { id: 'aparelho', nome: 'Na equipe', icone: 'users' },
    { id: 'servidor', nome: 'No servidor', icone: 'server' },
  ],
  componentes: [
    { id: 'navegador', nome: 'Navegador', papel: 'onde a equipe trabalha', icone: 'laptop', zona: 'aparelho', coluna: 0, linha: 0 },
    {
      id: 'painel',
      nome: 'Painel em React',
      papel: 'os pedidos, os clientes e os estornos',
      icone: 'layout-dashboard',
      zona: 'servidor',
      coluna: 1,
      linha: 0,
      vivo: { porta: 8080 },
    },
    { id: 'api', nome: 'API do painel', papel: 'o login e as consultas', icone: 'server', zona: 'servidor', coluna: 2, linha: 0, vivo: { porta: 3001 } },
    { id: 'replica', nome: 'Réplica do banco', papel: 'só leitura', icone: 'database', zona: 'servidor', coluna: 3, linha: 0 },
  ],
  ligacoes: [
    { de: 'navegador', para: 'painel', rotulo: 'HTTPS' },
    { de: 'painel', para: 'api', rotulo: '/api' },
    { de: 'api', para: 'replica' },
    { de: 'api', para: 'relatorios', rotulo: 'exporta' },
  ],
  fluxos: [
    {
      id: 'entrar',
      nome: 'Entrar no painel',
      passos: [
        { em: 'navegador', texto: 'Alguém da equipe abre o painel.' },
        { em: 'painel', texto: 'O painel pede o login à API.' },
        { em: 'api', texto: 'A API confere a senha e o papel de quem entra.' },
        { em: 'replica', texto: 'Os pedidos do dia vêm da réplica, sem pesar no banco principal.' },
      ],
    },
  ],
}
