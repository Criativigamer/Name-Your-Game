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