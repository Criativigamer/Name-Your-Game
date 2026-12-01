import {
    listPersonagensByRun, findPersonagemComConta, updatePersonagemById
} from '../repository/personagem.repository.js'
import { findRunById } from '../repository/run.repository.js'
import { httpError, pick } from '../utils/http.js'

const CAMPOS_PERFIL = ['nome', 'img_idle', 'img_act', 'img_down']

// Imagem a exibir conforme o estado (hp 0 => down)
function withEstado(p) {
    const estado = p.hp <= 0 ? 'down' : 'idle'
    return { ...p, estado, img_atual: estado === 'down' ? p.img_down : p.img_idle }
}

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
    return (await listPersonagensByRun(runId)).map(withEstado)
}

export async function getPersonagem(id, contaId) {
    return withEstado(await loadOwned(id, contaId))
}

// RF001/RF002: nome e imagens; act/down acompanham idle enquanto não tiverem imagem própria
export async function updateProfile(id, contaId, body) {
    const atual = await loadOwned(id, contaId)
    const dados = pick(body, CAMPOS_PERFIL)
    if (Object.keys(dados).length === 0) throw httpError(400, 'Nada para atualizar')

    if (dados.img_idle) {
        for (const campo of ['img_act', 'img_down']) {
            if (dados[campo] === undefined && atual[campo] === atual.img_idle) dados[campo] = dados.img_idle
        }
    }
    return withEstado(await updatePersonagemById(id, dados))
}

// Aplica variação (positiva ou negativa) em hp/mp; nunca fica abaixo de 0
export async function applyStats(id, contaId, { hp, mp } = {}) {
    const atual = await loadOwned(id, contaId)
    if (hp === undefined && mp === undefined) throw httpError(400, 'Informe hp e/ou mp')
    for (const v of [hp, mp]) {
        if (v !== undefined && !Number.isInteger(v)) throw httpError(400, 'hp e mp devem ser inteiros')
    }
    const dados = {}
    if (hp !== undefined) dados.hp = Math.max(0, atual.hp + hp)
    if (mp !== undefined) dados.mp = Math.max(0, atual.mp + mp)
    return withEstado(await updatePersonagemById(id, dados))
}
