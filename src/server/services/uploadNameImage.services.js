import {
    findPersonagemComConta, findInimigoComConta, updatePersonagemById,
    insertSkill, findSkillById, updateSkillById
} from '../repository/uploadNameImage.repository.js'
import { httpError, pick } from '../utils/http.js'

const CAMPOS_PERSONAGEM = ['nome', 'img_idle', 'img_act', 'img_down']
const CAMPOS_SKILL = ['nome', 'img', 'dmg', 'cost', 'descricao']

// Garante que o personagem/inimigo pertence à conta
async function assertDono(ownerType, ownerId, contaId) {
    if (!contaId) throw httpError(401, 'contaId é obrigatório')
    const achado = ownerType === 'personagem'
        ? await findPersonagemComConta(ownerId)
        : await findInimigoComConta(ownerId)
    if (!achado) throw httpError(404, `${ownerType} não encontrado`)
    if (achado.conta_id !== contaId) throw httpError(403, 'Recurso de outra conta')
    return achado
}

// RF001/RF002: nome e imagens do personagem
export async function editPersonagem(id, contaId, body) {
    const { dono: atual } = await assertDono('personagem', id, contaId)
    const dados = pick(body, CAMPOS_PERSONAGEM)
    if (Object.keys(dados).length === 0) throw httpError(400, 'Nada para atualizar')

    // act/down acompanham idle enquanto não tiverem imagem própria
    if (dados.img_idle) {
        for (const campo of ['img_act', 'img_down']) {
            if (dados[campo] === undefined && atual[campo] === atual.img_idle) dados[campo] = dados.img_idle
        }
    }
    return updatePersonagemById(id, dados)
}

// RF001: cria skill para personagem ou inimigo
export async function addSkill(contaId, { ownerType, ownerId, ...resto } = {}) {
    if (!['personagem', 'inimigo'].includes(ownerType) || !ownerId) {
        throw httpError(400, "ownerType ('personagem' | 'inimigo') e ownerId são obrigatórios")
    }
    const dados = pick(resto, CAMPOS_SKILL)
    if (!dados.nome || !dados.img) throw httpError(400, 'Skill exige nome e img')

    await assertDono(ownerType, ownerId, contaId)
    return insertSkill({
        ...dados,
        personagem_id: ownerType === 'personagem' ? ownerId : null,
        inimigo_id: ownerType === 'inimigo' ? ownerId : null
    })
}

export async function editSkill(id, contaId, body) {
    const atual = await findSkillById(id)
    if (!atual) throw httpError(404, 'Skill não encontrada')

    const ownerType = atual.personagem_id ? 'personagem' : 'inimigo'
    await assertDono(ownerType, atual.personagem_id ?? atual.inimigo_id, contaId)

    const dados = pick(body, CAMPOS_SKILL)
    if (Object.keys(dados).length === 0) throw httpError(400, 'Nada para atualizar')
    return updateSkillById(id, dados)
}
