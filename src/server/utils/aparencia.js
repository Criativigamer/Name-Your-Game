import { httpError } from './http.js'
import { salvarImagem, removerImagem } from './imagem.js'
import { getPersonagemBase, getInimigoBase, getSkillBase } from '../catalog/index.js'

export const MAX_NOME = 40
const FALLBACK = { nome_padrao: 'Desconhecido', img_padrao: '/assets/default/unknown.png' }

// Nome do pop-up: vazio/espaços => null (usa o padrão). Texto sem controle e com tamanho limitado.
export function lerNome(body) {
    const nome = body?.nome
    if (nome === undefined || nome === null) return null
    if (typeof nome !== 'string') throw httpError(400, 'nome deve ser texto')
    const limpo = nome.trim()
    if (/[\u0000-\u001f\u007f]/.test(limpo)) throw httpError(400, 'nome contém caracteres inválidos')
    if (limpo.length > MAX_NOME) throw httpError(400, `nome excede ${MAX_NOME} caracteres`)
    return limpo || null
}

// Fluxo único do pop-up (personagem, inimigo e skill):
// valida o nome -> salva a imagem nova -> grava no banco -> apaga a imagem antiga.
// Campo vazio vira null (padrão). Sempre marca personalizado = true (mesmo "Pular").
export async function aplicarAparencia({ contaId, atual, body, file, gravar }) {
    const nome = lerNome(body)
    const novaImg = file ? await salvarImagem(contaId, file.buffer) : null

    let row
    try {
        row = await gravar({ nome, img: novaImg, personalizado: true })
    } catch (err) {
        if (novaImg) await removerImagem(contaId, novaImg)
        throw err
    }
    await removerImagem(contaId, atual?.img)
    return row
}

export function comPadrao(row, base) {
    const b = base ?? FALLBACK
    return { nome: row.nome ?? b.nome_padrao, img: row.img ?? b.img_padrao }
}

// "Views": o que o front recebe, já com padrão aplicado. `personalizado: false` => abrir o pop-up.
export function viewPersonagem(row) {
    return { ...row, ...comPadrao(row, getPersonagemBase(row.codigo)), estado: row.hp <= 0 ? 'down' : 'idle' }
}
export function viewInimigo(row) {
    return { ...row, ...comPadrao(row, getInimigoBase(row.codigo)) }
}
export function viewSkill(row) {
    return { ...row, ...comPadrao(row, getSkillBase(row.codigo)) }
}
