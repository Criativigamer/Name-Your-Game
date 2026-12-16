import {
    findSkillsByPersonagem,
    findSkillsByInimigo,
    findSkillById,
    updateSkillById,
    findInimigoComConta,
} from '../repository/skill.repository.js'
import { findPersonagemComConta } from '../repository/personagem.repository.js'
import { httpError } from '../utils/http.js'
import { aplicarAparencia, viewSkill } from '../utils/aparencia.js'

const TIPOS = ['personagem', 'inimigo']
const CAMPOS_IMAGEM = ['img']

async function assertDono(ownerType, ownerId, contaId) {
    if (!contaId) throw httpError(401, 'Conta não identificada.')
    if (!TIPOS.includes(ownerType)) throw httpError(400, "ownerType deve ser 'personagem' ou 'inimigo'.")

    const achado =
        ownerType === 'personagem'
            ? await findPersonagemComConta(ownerId)
            : await findInimigoComConta(ownerId)
    if (!achado) throw httpError(404, `${ownerType} não encontrado.`)
    if (achado.conta_id !== contaId) throw httpError(403, 'Recurso de outra conta.')
    return achado.personagem ?? achado.inimigo
}

async function loadOwned(id, contaId) {
    const skill = await findSkillById(id)
    if (!skill) throw httpError(404, 'Skill não encontrada.')
    const ownerType = skill.personagem_id ? 'personagem' : 'inimigo'
    const dono = await assertDono(ownerType, skill.personagem_id ?? skill.inimigo_id, contaId)
    return { skill, ownerType, dono }
}

export async function listByOwner(ownerType, ownerId, contaId) {
    await assertDono(ownerType, ownerId, contaId)
    const lista =
        ownerType === 'personagem'
            ? await findSkillsByPersonagem(ownerId)
            : await findSkillsByInimigo(ownerId)
    return lista.map(viewSkill)
}

export async function getSkill(id, contaId) {
    return viewSkill((await loadOwned(id, contaId)).skill)
}

/** RF001 — atualiza nome e/ou imagem da skill (dmg/cost/descrição são imutáveis). */
export async function updateAparencia(id, contaId, body, files) {
    const { skill } = await loadOwned(id, contaId)
    const row = await aplicarAparencia({
        contaId,
        atual: skill,
        body,
        files,
        camposImagem: CAMPOS_IMAGEM,
        gravar: (dados) => updateSkillById(id, dados),
    })
    return viewSkill(row)
}
