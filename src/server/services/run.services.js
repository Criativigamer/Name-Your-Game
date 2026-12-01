import {
    insertRun, insertPersonagens, findRunsByConta, findRunById, updateRunById,
    findPersonagensByRun, findInimigosByRun, resetRunData
} from '../repository/run.repository.js'
import { chooseEnemyAction } from './enemy.services.js'
import { httpError } from '../utils/http.js'

const DEFAULT_IMG = '/assets/default.png'

// Os 3 personagens padrão de cada run (relação 1:3 do escopo)
function defaultPersonagens(runId) {
    return [1, 2, 3].map((n) => ({
        run_id: runId,
        nome: `Personagem ${n}`,
        img_idle: DEFAULT_IMG,
        img_act: DEFAULT_IMG,
        img_down: DEFAULT_IMG,
        hp: 100,
        mp: 50
    }))
}

// Busca a run e garante que pertence à conta
async function loadOwnedRun(runId, contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    const run = await findRunById(runId)
    if (!run) throw httpError(404, 'Run não encontrada')
    if (run.conta_id !== contaId) throw httpError(403, 'Esta run não pertence à sua conta')
    return run
}

// UC004
export async function createRun(contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    const run = await insertRun({
        conta_id: contaId,
        status: 'ativa',
        iniciadaEM: new Date().toISOString().slice(0, 10),
        turnoAtual: 0
    })
    const personagens = await insertPersonagens(defaultPersonagens(run.id))
    return { run, personagens, inimigos: [] }
}

export async function listRuns(contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    return findRunsByConta(contaId)
}

// UC005
export async function resumeRun(runId, contaId) {
    const run = await loadOwnedRun(runId, contaId)
    const atualizada = run.status === 'ativa' ? run : await updateRunById(runId, { status: 'ativa' })
    const [personagens, inimigos] = await Promise.all([
        findPersonagensByRun(runId), findInimigosByRun(runId)
    ])
    return { run: atualizada, personagens, inimigos }
}

export async function pauseRun(runId, contaId) {
    await loadOwnedRun(runId, contaId)
    return updateRunById(runId, { status: 'pausada' })
}

// UC006: apaga uploads e volta ao estado padrão
export async function resetRun(runId, contaId) {
    await loadOwnedRun(runId, contaId)
    await resetRunData(runId)
    const personagens = await insertPersonagens(defaultPersonagens(runId))
    const run = await findRunById(runId)
    return { run, personagens, inimigos: [] }
}

// RF006 + RF004: personagens primeiro, depois inimigos, em rodízio
export async function nextTurn(runId, contaId) {
    const run = await loadOwnedRun(runId, contaId)
    if (run.status !== 'ativa') throw httpError(409, 'A run não está ativa')

    const [personagens, inimigos] = await Promise.all([
        findPersonagensByRun(runId), findInimigosByRun(runId)
    ])
    const ordem = [
        ...personagens.map((p) => ({ lado: 'personagem', id: p.id, nome: p.nome })),
        ...inimigos.map((i) => ({ lado: 'inimigo', id: i.id, nome: i.nome }))
    ]
    if (ordem.length === 0) throw httpError(400, 'Não há combatentes nesta run')

    const ator = ordem[run.turnoAtual % ordem.length]
    const acao = ator.lado === 'inimigo' ? await chooseEnemyAction(ator.id) : null

    await updateRunById(runId, { turnoAtual: run.turnoAtual + 1 })
    return { turno: run.turnoAtual, ator, acao }
}
