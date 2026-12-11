import {
    listPersonagensByRun, findPersonagemComConta, updatePersonagemById
} from '../repository/personagem.repository.js'
import { findRunById } from '../repository/run.repository.js'
import { httpError } from '../utils/http.js'
import { aplicarAparencia, viewPersonagem } from '../utils/aparencia.js'

// Busca o personagem e garante que pertence à conta
async function loadOwned(id, contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    const achado = await findPersonagemComConta(id)
    if (!achado) throw httpError(404, 'Personagem não encontrado')
    if (achado.conta_id !== contaId) throw httpError(403, 'Personagem de outra conta')
    return achado.personagem
}

export async function listByRun(runId, contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    const run = await findRunById(runId)
    if (!run) throw httpError(404, 'Run não encontrada')
    if (run.conta_id !== contaId) throw httpError(403, 'Esta run não pertence à sua conta')
    return (await listPersonagensByRun(runId)).map(viewPersonagem)
}

export async function getPersonagem(id, contaId) {
    return viewPersonagem(await loadOwned(id, contaId))
}

// Pop-up de nome + imagem (campos vazios => padrão)
export async function updateAparencia(id, contaId, body, file) {
    const atual = await loadOwned(id, contaId)
    const row = await aplicarAparencia({
        contaId, atual, body, file, gravar: (dados) => updatePersonagemById(id, dados)
    })
    return viewPersonagem(row)
}

import { aplicarDano, gastarMp, recuperarMp, MP_REGEN_POR_RODADA } from '../utils/combate.js'
import * as personagemRepository from '../repository/personagem.repository.js'

// Cada função recebe o personagem ATUAL, grava o novo estado e devolve uma cópia
// atualizada — quem chama continua trabalhando com valores em dia, sem reler o banco.

/** Tira HP de um personagem. Retorna { personagem, danoCausado }. */
export async function aplicarDanoAoPersonagem(alvo, dano, executor) {
    const { hp, danoCausado } = aplicarDano(alvo, dano)
    await personagemRepository.atualizarStatus(alvo.id, { hp, mp: alvo.mp }, executor)
    return { personagem: { ...alvo, hp }, danoCausado }
}

/** Cobra o custo de MP de uma skill. Lança erro se não houver MP suficiente. */
export async function gastarMpDoPersonagem(ator, custo, executor) {
    const mp = gastarMp(ator, custo)
    await personagemRepository.atualizarStatus(ator.id, { hp: ator.hp, mp }, executor)
    return { ...ator, mp }
}

/** Fim da rodada: cada personagem vivo recupera MP. Só grava quem realmente mudou. */
export async function recuperarMpDosPersonagens(personagens, executor, quantidade = MP_REGEN_POR_RODADA) {
    const atualizados = []
    for (const p of personagens) {
        const mp = recuperarMp(p, quantidade)
        if (mp !== p.mp) await personagemRepository.atualizarStatus(p.id, { hp: p.hp, mp }, executor)
        atualizados.push({ ...p, mp })
    }
    return atualizados
}

/** UC006 — chame dentro do resetar da run: HP e MP voltam ao máximo. */
export async function restaurarStatusDaRun(runId, executor) {
    return personagemRepository.restaurarStatusDaRun(runId, executor)
}