import {
    findSkillsByPersonagem, findSkillsByInimigo, findSkillById, updateSkillById, findInimigoComConta
} from '../repository/skill.repository.js'
import { findPersonagemComConta, updatePersonagemById } from '../repository/personagem.repository.js'
import { httpError } from '../utils/http.js'
import { aplicarAparencia, viewSkill } from '../utils/aparencia.js'

const TIPOS = ['personagem', 'inimigo']

// Garante que o personagem/inimigo dono pertence à conta; devolve o dono
async function assertDono(ownerType, ownerId, contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    if (!TIPOS.includes(ownerType)) throw httpError(400, "ownerType deve ser 'personagem' ou 'inimigo'")

    const achado = ownerType === 'personagem'
        ? await findPersonagemComConta(ownerId)
        : await findInimigoComConta(ownerId)
    if (!achado) throw httpError(404, `${ownerType} não encontrado`)
    if (achado.conta_id !== contaId) throw httpError(403, 'Recurso de outra conta')
    return achado.personagem ?? achado.inimigo
}

// Carrega a skill e valida o dono; devolve { skill, ownerType, dono }
async function loadOwned(id, contaId) {
    const skill = await findSkillById(id)
    if (!skill) throw httpError(404, 'Skill não encontrada')
    const ownerType = skill.personagem_id ? 'personagem' : 'inimigo'
    const dono = await assertDono(ownerType, skill.personagem_id ?? skill.inimigo_id, contaId)
    return { skill, ownerType, dono }
}

export async function listByOwner(ownerType, ownerId, contaId) {
    await assertDono(ownerType, ownerId, contaId)
    const lista = ownerType === 'personagem'
        ? await findSkillsByPersonagem(ownerId)
        : await findSkillsByInimigo(ownerId)
    return lista.map(viewSkill)
}

export async function getSkill(id, contaId) {
    return viewSkill((await loadOwned(id, contaId)).skill)
}

// Pop-up de nome + imagem da skill (dmg/cost/descrição são fixos do catálogo)
export async function updateAparencia(id, contaId, body, file) {
    const { skill } = await loadOwned(id, contaId)
    const row = await aplicarAparencia({
        contaId, atual: skill, body, file, gravar: (dados) => updateSkillById(id, dados)
    })
    return viewSkill(row)
}

// Personagem usa a skill: confere hp/mp, desconta o custo e devolve o dano
export async function useSkill(id, contaId) {
    const { skill, ownerType, dono } = await loadOwned(id, contaId)
    if (ownerType !== 'personagem') throw httpError(400, 'Skills de inimigo são usadas pela IA (/enemy/:id/act)')
    if (dono.hp <= 0) throw httpError(409, 'Personagem está caído')

    const custo = skill.cost ?? 0
    if (dono.mp < custo) throw httpError(409, 'MP insuficiente')

    const atualizado = await updatePersonagemById(dono.id, { mp: dono.mp - custo })
    return { skill: viewSkill(skill).nome, dmg: skill.dmg ?? 0, custo, mpRestante: atualizado.mp }
}