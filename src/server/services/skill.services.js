import {
    findSkillsByPersonagem, findSkillsByInimigo, findSkillById, insertSkill,
    updateSkillById, deleteSkillById, findInimigoComConta
} from '../repository/skill.repository.js'
import { findPersonagemComConta, updatePersonagemById } from '../repository/personagem.repository.js'
import { httpError, pick } from '../utils/http.js'

const TIPOS = ['personagem', 'inimigo']
const CAMPOS = ['nome', 'img', 'dmg', 'cost', 'descricao']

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

function validarNumeros(dados) {
    for (const campo of ['dmg', 'cost']) {
        const v = dados[campo]
        if (v !== undefined && v !== null && (!Number.isInteger(v) || v < 0)) {
            throw httpError(400, `${campo} deve ser um inteiro >= 0`)
        }
    }
}

export async function listByOwner(ownerType, ownerId, contaId) {
    await assertDono(ownerType, ownerId, contaId)
    return ownerType === 'personagem' ? findSkillsByPersonagem(ownerId) : findSkillsByInimigo(ownerId)
}

export async function getSkill(id, contaId) {
    return (await loadOwned(id, contaId)).skill
}

// RF001: skill com nome e imagem enviados pelo jogador
export async function createSkill(contaId, { ownerType, ownerId, ...resto } = {}) {
    if (!ownerId) throw httpError(400, 'ownerId é obrigatório')
    const dados = pick(resto, CAMPOS)
    if (!dados.nome || !dados.img) throw httpError(400, 'Skill exige nome e img')
    validarNumeros(dados)

    await assertDono(ownerType, ownerId, contaId)
    return insertSkill({
        ...dados,
        personagem_id: ownerType === 'personagem' ? ownerId : null,
        inimigo_id: ownerType === 'inimigo' ? ownerId : null
    })
}

export async function updateSkill(id, contaId, body) {
    await loadOwned(id, contaId)
    const dados = pick(body, CAMPOS)
    if (Object.keys(dados).length === 0) throw httpError(400, 'Nada para atualizar')
    validarNumeros(dados)
    return updateSkillById(id, dados)
}

export async function removeSkill(id, contaId) {
    await loadOwned(id, contaId)
    await deleteSkillById(id)
}

// Personagem usa a skill: confere hp/mp, desconta o custo e devolve o dano
export async function useSkill(id, contaId) {
    const { skill, ownerType, dono } = await loadOwned(id, contaId)
    if (ownerType !== 'personagem') throw httpError(400, 'Skills de inimigo são usadas pela IA (/enemy/:id/act)')
    if (dono.hp <= 0) throw httpError(409, 'Personagem está caído')

    const custo = skill.cost ?? 0
    if (dono.mp < custo) throw httpError(409, 'MP insuficiente')

    const atualizado = await updatePersonagemById(dono.id, { mp: dono.mp - custo })
    return { skill: skill.nome, dmg: skill.dmg ?? 0, custo, mpRestante: atualizado.mp }
}
