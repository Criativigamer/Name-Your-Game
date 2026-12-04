import {
    insertRun, insertPersonagens, insertSkills, findRunsByConta, findRunById, updateRunById,
    findPersonagensByRun, findInimigosByRun, findImagensByRun, resetRunData, updatePersonagemStats
} from '../repository/run.repository.js'
import { chooseEnemyAction } from './enemy.services.js'
import { PERSONAGENS, getPersonagemBase, montarSkill } from '../catalog/index.js'
import { removerImagem } from '../utils/imagem.js'
import { viewPersonagem, viewInimigo } from '../utils/aparencia.js'
import { httpError } from '../utils/http.js'

// Busca a run e garante que pertence à conta
async function loadOwnedRun(runId, contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    const run = await findRunById(runId)
    if (!run) throw httpError(404, 'Run não encontrada')
    if (run.conta_id !== contaId) throw httpError(403, 'Esta run não pertence à sua conta')
    return run
}

// Personagens e skills FIXOS do catálogo, com nome/imagem no padrão (null) e personalizado = false
async function criarElencoPadrao(runId) {
    const personagens = await insertPersonagens(PERSONAGENS.map((b) => ({
        run_id: runId, codigo: b.codigo, nome: null, img: null, personalizado: false, hp: b.hp, mp: b.mp
    })))
    const skills = personagens.flatMap((p) =>
        getPersonagemBase(p.codigo).skills.map((sc) => montarSkill(sc, { personagem_id: p.id })))
    await insertSkills(skills)
    return personagens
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
    const personagens = await criarElencoPadrao(run.id)
    return { run, personagens: personagens.map(viewPersonagem), inimigos: [] }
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
    return { run: atualizada, personagens: personagens.map(viewPersonagem), inimigos: inimigos.map(viewInimigo) }
}

export async function pauseRun(runId, contaId) {
    await loadOwnedRun(runId, contaId)
    return updateRunById(runId, { status: 'pausada' })
}

// UC006: inimigos somem, personagens/skills voltam ao padrão (nome, imagem, hp, mp); arquivos são apagados
export async function resetRun(runId, contaId) {
    await loadOwnedRun(runId, contaId)

    const imagens = await findImagensByRun(runId)
    await resetRunData(runId)

    const personagens = await findPersonagensByRun(runId)
    await Promise.all(personagens.map((p) => {
        const b = getPersonagemBase(p.codigo)
        return b ? updatePersonagemStats(p.id, { hp: b.hp, mp: b.mp }) : null
    }))
    // arquivos só são apagados depois que o banco foi atualizado
    await Promise.all(imagens.map((img) => removerImagem(contaId, img)))

    const [run, atualizados] = await Promise.all([findRunById(runId), findPersonagensByRun(runId)])
    return { run, personagens: atualizados.map(viewPersonagem), inimigos: [] }
}

// RF006 + RF004: personagens primeiro, depois inimigos, em rodízio
export async function nextTurn(runId, contaId) {
    const run = await loadOwnedRun(runId, contaId)
    if (run.status !== 'ativa') throw httpError(409, 'A run não está ativa')

    const [personagens, inimigos] = await Promise.all([
        findPersonagensByRun(runId), findInimigosByRun(runId)
    ])
    const ordem = [
        ...personagens.map((p) => ({ lado: 'personagem', id: p.id, nome: viewPersonagem(p).nome })),
        ...inimigos.map((i) => ({ lado: 'inimigo', id: i.id, nome: viewInimigo(i).nome }))
    ]
    if (ordem.length === 0) throw httpError(400, 'Não há combatentes nesta run')

    const ator = ordem[run.turnoAtual % ordem.length]
    const acao = ator.lado === 'inimigo' ? await chooseEnemyAction(ator.id) : null

    await updateRunById(runId, { turnoAtual: run.turnoAtual + 1 })
    return { turno: run.turnoAtual, ator, acao }
}