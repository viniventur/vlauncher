// A ordem dos quadros do mapa juntado: quem aponta para outro vem antes dele (o front à esquerda da API, no
// sentido da requisição). Genérica: recebe as entradas e para quais delas cada uma aponta.

/** Para quais entradas cada entrada aponta (a que não está no mapa não aponta para nenhuma). */
export type Apontadas<T> = Map<T, Set<T>>

/**
 * Ordenação topológica estável: entre as livres, vence a que veio antes. Quando trava, solta a primeira das que
 * sobram, na ordem recebida, que está num ciclo, e continua: quem fica fora do ciclo ainda vem depois de quem
 * aponta para ele.
 */
export function ordenar<T>(entradas: T[], aponta: Apontadas<T>): T[] {
  const alvosDe = (e: T) => aponta.get(e) ?? new Set<T>()
  const apontadaPor = new Map(entradas.map((e) => [e, 0]))
  for (const e of entradas) for (const alvo of alvosDe(e)) apontadaPor.set(alvo, apontadaPor.get(alvo)! + 1)
  const ordem: T[] = []
  while (ordem.length < entradas.length) {
    const resto = entradas.filter((e) => !ordem.includes(e))
    // Sem livre, cada uma das que sobram é apontada por outra que sobra: alguma delas está num ciclo.
    const proxima = resto.find((e) => apontadaPor.get(e) === 0) ?? resto.find((e) => voltaAEla(e, resto, alvosDe))!
    ordem.push(proxima)
    for (const alvo of alvosDe(proxima)) apontadaPor.set(alvo, apontadaPor.get(alvo)! - 1)
  }
  return ordem
}

// A entrada chega a ela mesma andando pelas setas entre as que sobram.
function voltaAEla<T>(inicio: T, resto: T[], alvosDe: (e: T) => Set<T>) {
  const fila = [inicio]
  for (let i = 0; i < fila.length; i++) {
    for (const alvo of alvosDe(fila[i]!)) {
      if (alvo === inicio) return true
      if (resto.includes(alvo) && !fila.includes(alvo)) fila.push(alvo)
    }
  }
  return false
}
