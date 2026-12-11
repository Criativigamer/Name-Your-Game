import {
    insertInimigo, findInimigoById, updateInimigoById, findInimigoByCodigoAndConta,
    findSkillsByInimigo, insertSkills
} from '../repository/enemy.repository.js'
import { findRunById, findInimigosByRun } from '../repository/run.repository.js'
import { getInimigoBase, montarSkill } from '../catalog/index.js'
import { copiarImagem } from '../utils/imagem.js'
import { aplicarAparencia, viewInimigo, viewSkill } from '../utils/aparencia.js'
import { httpError } from '../utils/http.js'

async function assertRunOwner(runId, contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    const run = await findRunById(runId)
    if (!run) throw httpError(404, 'Run não encontrada')
    if (run.conta_id !== contaId) throw httpError(403, 'Esta run não pertence à sua conta')
}

async function loadOwned(id, contaId) {
    const inimigo = await findInimigoById(id)
    if (!inimigo) throw httpError(404, 'Inimigo não encontrado')
    await assertRunOwner(inimigo.run_id, contaId)
    return inimigo
}

// Um encontro com inimigo FIXO do catálogo (UC003). Sem nome/imagem enviados: padrão.
// RF003: se a conta já personalizou esse tipo, copia nome, imagem e skills (arquivos duplicados),
// e o inimigo já nasce personalizado => o front não abre o pop-up de novo.
export async function registerEnemy({ contaId, runId, codigo } = {}) {
    if (!runId || !codigo) throw httpError(400, 'runId e codigo são obrigatórios')
    await assertRunOwner(runId, contaId)

    const base = getInimigoBase(codigo)
    if (!base) throw httpError(404, 'Tipo de inimigo inexistente')

    const modelo = await findInimigoByCodigoAndConta(contaId, codigo)
    const skillsModelo = modelo ? await findSkillsByInimigo(modelo.id) : []

    const inimigo = await insertInimigo({
        run_id: runId, codigo,
        nome: modelo?.nome ?? null,
        img: modelo ? await copiarImagem(contaId, modelo.img) : null,
        personalizado: Boolean(modelo)
    })

    const linhas = await Promise.all(base.skills.map(async (sc) => {
        const m = skillsModelo.find((s) => s.codigo === sc)
        return montarSkill(sc, {
            inimigo_id: inimigo.id,
            nome: m?.nome ?? null,
            img: m ? await copiarImagem(contaId, m.img) : null,
            personalizado: Boolean(m?.personalizado)
        })
    }))
    const skills = await insertSkills(linhas)

    return { inimigo: viewInimigo(inimigo), skills: skills.map(viewSkill), reutilizado: Boolean(modelo) }
}

export async function listEnemies(runId, contaId) {
    await assertRunOwner(runId, contaId)
    return (await findInimigosByRun(runId)).map(viewInimigo)
}

// Pop-up de nome + imagem do inimigo (campos vazios => padrão)
export async function updateAparencia(id, contaId, body, file) {
    const atual = await loadOwned(id, contaId)
    const row = await aplicarAparencia({
        contaId, atual, body, file, gravar: (dados) => updateInimigoById(id, dados)
    })
    return viewInimigo(row)
}

// RF004: "IA" simples, sorteia uma skill do inimigo
export async function chooseEnemyAction(inimigoId) {
    const skills = (await findSkillsByInimigo(inimigoId)).map(viewSkill)
    if (skills.length === 0) return { tipo: 'passar' }
    const escolhida = skills[Math.floor(Math.random() * skills.length)]
    return { tipo: 'skill', skillId: escolhida.id, nome: escolhida.nome, dmg: escolhida.dmg }
}

export async function actEnemy(inimigoId, contaId) {
    await loadOwned(inimigoId, contaId)
    return chooseEnemyAction(inimigoId)
}