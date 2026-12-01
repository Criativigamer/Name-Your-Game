import {
    insertInimigo, findInimigoById, findInimigoByTipoAndConta,
    findSkillsByInimigo, insertSkills
} from '../repository/enemy.repository.js'
import { findRunById, findInimigosByRun } from '../repository/run.repository.js'
import { httpError } from '../utils/http.js'

async function assertRunOwner(runId, contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    const run = await findRunById(runId)
    if (!run) throw httpError(404, 'Run não encontrada')
    if (run.conta_id !== contaId) throw httpError(403, 'Esta run não pertence à sua conta')
}

// UC003 + RF003: se o tipo já existe na conta, reaproveita nome, imagens e skills
export async function registerEnemy({ contaId, runId, tipo, nome, img_idle, img_act } = {}) {
    if (!runId || !tipo) throw httpError(400, 'runId e tipo são obrigatórios')
    await assertRunOwner(runId, contaId)

    const modelo = await findInimigoByTipoAndConta(contaId, tipo)

    let dados
    if (modelo) {
        dados = {
            nome: nome ?? modelo.nome,
            img_idle: img_idle ?? modelo.img_idle,
            img_act: img_act ?? modelo.img_act
        }
    } else {
        if (!nome || !img_idle) throw httpError(400, 'Novo tipo de inimigo exige nome e img_idle')
        dados = { nome, img_idle, img_act: img_act ?? img_idle }
    }

    const inimigo = await insertInimigo({ run_id: runId, tipo, ...dados })

    let skills = []
    if (modelo) {
        const base = await findSkillsByInimigo(modelo.id)
        if (base.length) {
            skills = await insertSkills(
                base.map(({ id, personagem_id, inimigo_id, ...resto }) => ({ ...resto, inimigo_id: inimigo.id }))
            )
        }
    }
    return { inimigo, skills, reutilizado: Boolean(modelo) }
}

export async function listEnemies(runId, contaId) {
    await assertRunOwner(runId, contaId)
    return findInimigosByRun(runId)
}

// RF004: "IA" simples, sorteia uma skill do inimigo
export async function chooseEnemyAction(inimigoId) {
    const skills = await findSkillsByInimigo(inimigoId)
    if (skills.length === 0) return { tipo: 'passar' }
    const escolhida = skills[Math.floor(Math.random() * skills.length)]
    return { tipo: 'skill', skillId: escolhida.id, nome: escolhida.nome, dmg: escolhida.dmg }
}

export async function actEnemy(inimigoId, contaId) {
    const inimigo = await findInimigoById(inimigoId)
    if (!inimigo) throw httpError(404, 'Inimigo não encontrado')
    await assertRunOwner(inimigo.run_id, contaId)
    return chooseEnemyAction(inimigoId)
}
