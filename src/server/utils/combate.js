/**
 * Regras puras de combate: HP, MP, ordem de turno, condição de vitória/derrota e IA do inimigo.
 */

/** MP que cada personagem vivo recupera ao fim de uma rodada (jogador + inimigo). */
export const MP_REGEN_POR_RODADA = 10

/** Mantém `valor` dentro de [minimo, maximo]. */
export function limitar(valor, minimo, maximo) {
    return Math.min(Math.max(valor, minimo), maximo)
}

/** Converte para inteiro >= 0. Qualquer coisa inválida (NaN, null, negativo) vira 0. */
function inteiroNaoNegativo(valor) {
    const n = Math.floor(Number(valor))
    return Number.isFinite(n) && n > 0 ? n : 0
}

/** Combatente com HP 0 está derrotado (personagem exibe sprite `down`). */
export function estaDerrotado(combatente) {
    return combatente.hp <= 0
}

/**
 * De quem é o turno: turnoAtual par = jogador, ímpar = inimigo.
 * Como o backend resolve jogador + inimigo numa só requisição, turnoAtual sobe de 2 em 2.
 */
export function turnoDe(turnoAtual) {
    return turnoAtual % 2 === 0 ? 'personagem' : 'inimigo'
}

/**
 * Resultado da run:
 * - 'derrota' quando todos os personagens estão com HP 0
 * - 'vitoria' quando todas as ondas foram vencidas (inimigos >= totalOndas e todos com HP 0)
 * - null enquanto a batalha segue ativa
 */
export function resultadoDaRun(personagens, inimigos = [], totalOndas = 0) {
    if (personagens.length > 0 && personagens.every(estaDerrotado)) return 'derrota'
    if (totalOndas > 0 && inimigos.length >= totalOndas && inimigos.every(estaDerrotado)) return 'vitoria'
    return null
}

/**
 * Aplica dano a qualquer combatente ({ hp, hpMax }) sem deixar passar de 0.
 * Retorna { hp, danoCausado } (dano efetivo).
 */
export function aplicarDano(alvo, dano) {
    const teto = alvo.hpMax ?? alvo.hp
    const hp = limitar(alvo.hp - inteiroNaoNegativo(dano), 0, teto)
    return { hp, danoCausado: alvo.hp - hp }
}

/** Devolve o MP restante depois de pagar `custo`. Lança erro se não houver MP suficiente. */
export function gastarMp(personagem, custo) {
    const valor = inteiroNaoNegativo(custo)
    if (valor > personagem.mp) throw new Error('MP insuficiente.')
    return personagem.mp - valor
}

/** Devolve o MP depois de recuperar `quantidade` (teto = mpMax). Derrotados não recuperam. */
export function recuperarMp(personagem, quantidade) {
    if (estaDerrotado(personagem)) return personagem.mp
    return limitar(personagem.mp + inteiroNaoNegativo(quantidade), 0, personagem.mpMax)
}

/**
 * Decide se o jogador pode usar a skill agora. Retorna { ok, motivo }.
 */
export function podeUsarSkill({ turnoAtual, personagens, personagem, skill, inimigos = [], totalOndas = 0 }) {
    if (resultadoDaRun(personagens, inimigos, totalOndas)) return { ok: false, motivo: 'A run terminou.' }
    if (turnoDe(turnoAtual) !== 'personagem') return { ok: false, motivo: 'Não é a sua vez.' }
    if (estaDerrotado(personagem)) return { ok: false, motivo: 'Este personagem está derrotado.' }
    if ((skill.cost ?? 0) > personagem.mp) return { ok: false, motivo: 'MP insuficiente.' }
    return { ok: true, motivo: null }
}

/**
 * IA do inimigo (RF004): sorteia uma skill e um alvo vivo.
 * `sorteio` é injetável (padrão Math.random) para os testes serem determinísticos.
 */
export function escolherAcaoDoInimigo({ skills, personagens }, sorteio = Math.random) {
    const vivos = personagens.filter((p) => !estaDerrotado(p))
    if (skills.length === 0 || vivos.length === 0) return null
    return {
        skill: skills[Math.floor(sorteio() * skills.length)],
        alvo: vivos[Math.floor(sorteio() * vivos.length)],
    }
}
