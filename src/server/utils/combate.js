/**
 * Regras de combate: HP, MP, ordem de turno e IA do inimigo.
 *
 * São funções PURAS: não acessam banco nem Express, só recebem dados e devolvem
 * valores novos (nunca alteram o objeto recebido). Por isso dá para testar com
 * jest sem mock, e o services só precisa orquestrar (ler -> aplicar regra -> salvar).
 *
 * Os textos de recusa são os mesmos de podeUsarSkill() em
 * frontend/src/hooks/useBatalha.js, para o jogador ver a mesma mensagem
 * venha ela do botão (front) ou de um 409 (back).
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

/** Personagem com HP 0 está derrotado (o front mostra o sprite `down`). */
export function estaDerrotado(personagem) {
    return personagem.hp <= 0
}

/**
 * De quem é o turno. Mesma regra do frontend (turnoDe em useBatalha.js):
 * turnoAtual par = jogador, ímpar = inimigo.
 * Como o back resolve jogador + inimigo numa só requisição, turnoAtual sobe de 2 em 2
 * e a paridade nunca muda entre requisições.
 */
export function turnoDe(turnoAtual) {
    return turnoAtual % 2 === 0 ? 'personagem' : 'inimigo'
}

/** 'derrota' quando todos os personagens estão com HP 0; senão null (a run segue). */
export function resultadoDaRun(personagens) {
    return personagens.length > 0 && personagens.every(estaDerrotado) ? 'derrota' : null
}

/**
 * Tira HP do personagem sem deixar passar de 0.
 * Retorna { hp, danoCausado }; danoCausado é o dano EFETIVO
 * (um golpe de 50 em quem tem 20 de HP causa 20).
 */
export function aplicarDano(personagem, dano) {
    const hp = limitar(personagem.hp - inteiroNaoNegativo(dano), 0, personagem.hpMax)
    return { hp, danoCausado: personagem.hp - hp }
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
 * É a versão do servidor de podeUsarSkill() do frontend: o front só desabilita o
 * botão, quem realmente barra a jogada é esta função.
 */
export function podeUsarSkill({ turnoAtual, personagens, personagem, skill }) {
    if (resultadoDaRun(personagens)) return { ok: false, motivo: 'A run terminou.' }
    if (turnoDe(turnoAtual) !== 'personagem') return { ok: false, motivo: 'Não é a sua vez.' }
    if (estaDerrotado(personagem)) return { ok: false, motivo: 'Este personagem está derrotado.' }
    if ((skill.cost ?? 0) > personagem.mp) return { ok: false, motivo: 'MP insuficiente.' }
    return { ok: true, motivo: null }
}

/**
 * IA do inimigo (RF004): sorteia uma skill e um alvo vivo.
 * `sorteio` é injetável (padrão Math.random) para os testes serem determinísticos.
 * Retorna { skill, alvo } ou null se não houver skill ou alvo vivo.
 */
export function escolherAcaoDoInimigo({ skills, personagens }, sorteio = Math.random) {
    const vivos = personagens.filter((p) => !estaDerrotado(p))
    if (skills.length === 0 || vivos.length === 0) return null
    return {
        skill: skills[Math.floor(sorteio() * skills.length)],
        alvo: vivos[Math.floor(sorteio() * vivos.length)],
    }
}

/**
 * Converte uma entrada do catálogo (catalog/personagens.js) na linha a inserir
 * quando a run é criada. Garante que o personagem nasce com HP e MP cheios.
 * img_act/img_down vazios ('') significam "usar o idle" (o Sprite do front já faz isso).
 */
export function montarPersonagemInicial(entrada, runId) {
    return {
        run_id: runId,
        nome: entrada.nome,
        img_idle: entrada.img_idle,
        img_act: entrada.img_act ?? '',
        img_down: entrada.img_down ?? '',
        ordem: entrada.ordem,
        hpMax: entrada.hpMax,
        mpMax: entrada.mpMax,
        hp: entrada.hpMax,
        mp: entrada.mpMax,
    }
}
