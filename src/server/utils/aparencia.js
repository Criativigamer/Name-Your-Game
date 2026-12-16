import { httpError } from './http.js'
import { salvarImagem, removerImagem } from './imagem.js'
import { getPersonagemBase, getInimigoBase, getSkillBase } from '../catalog/index.js'

export const MAX_NOME = 40
const FALLBACK = { nome_padrao: 'Desconhecido', img_padrao: '/assets/default/unknown.png' }

/**
 * Lê e valida o campo `nome`:
 * - ausente (`undefined`): mantém `atualNome` (permite atualizar apenas imagens).
 * - `null` ou vazio/espaços: retorna `null` (restaura nome padrão do catálogo).
 * - texto válido: trim até MAX_NOME caracteres sem caracteres de controle.
 */
export function lerNome(body, atualNome = undefined) {
    const temCampo = body && Object.prototype.hasOwnProperty.call(body, 'nome')
    if (!temCampo || body.nome === undefined) {
        return atualNome !== undefined ? atualNome : null
    }
    const nome = body.nome
    if (nome === null) return null
    if (typeof nome !== 'string') throw httpError(400, 'nome deve ser texto')
    const limpo = nome.trim()
    if (/[\u0000-\u001f\u007f]/.test(limpo)) throw httpError(400, 'nome contém caracteres inválidos')
    if (limpo.length > MAX_NOME) throw httpError(400, `nome excede ${MAX_NOME} caracteres`)
    return limpo || null
}

function obterArquivo(files, campo) {
    if (!files) return null
    if (Array.isArray(files[campo]) && files[campo][0]) return files[campo][0]
    if (campo === 'img' && Array.isArray(files.imagem) && files.imagem[0]) return files.imagem[0]
    return null
}

/**
 * Fluxo unificado de atualização de aparência (multi-sprite ou imagem única):
 * - Valida o nome ANTES de gravar qualquer arquivo em disco.
 * - Salva apenas os arquivos efetivamente enviados; campos sem novo arquivo PRESERVAM a imagem atual.
 * - Em caso de erro ao salvar outro arquivo ou gravar no banco, remove os arquivos recém-criados (sem órfãos).
 * - Após sucesso no banco, remove somente as imagens antigas que foram substituídas.
 */
export async function aplicarAparencia({ contaId, atual = {}, body, files, camposImagem, gravar }) {
    const nome = lerNome(body, atual?.nome ?? null)
    const imagensFinais = {}
    const salvasNovas = []
    const antigasParaRemover = []

    try {
        for (const campo of camposImagem) {
            const arquivo = obterArquivo(files, campo)
            if (arquivo) {
                const novaUrl = await salvarImagem(contaId, arquivo.buffer)
                imagensFinais[campo] = novaUrl
                salvasNovas.push(novaUrl)
                if (atual?.[campo]) antigasParaRemover.push(atual[campo])
            } else {
                imagensFinais[campo] = atual?.[campo] ?? null
            }
        }
    } catch (err) {
        await Promise.all(salvasNovas.map((u) => removerImagem(contaId, u)))
        throw err
    }

    let row
    try {
        row = await gravar({ nome, ...imagensFinais, personalizado: true })
    } catch (err) {
        await Promise.all(salvasNovas.map((u) => removerImagem(contaId, u)))
        throw err
    }

    await Promise.all(antigasParaRemover.map((u) => removerImagem(contaId, u)))
    return row
}

// Views serializadas para o frontend (padrão do catálogo + fallback de act/down para idle)
export function viewPersonagem(row) {
    const base = getPersonagemBase(row.codigo) ?? FALLBACK
    const imgIdle = row.img_idle ?? base.img_padrao
    return {
        id: row.id,
        run_id: row.run_id,
        codigo: row.codigo,
        ordem: row.ordem ?? 0,
        nome: row.nome ?? base.nome_padrao,
        img_idle: imgIdle,
        img_act: row.img_act ?? imgIdle,
        img_down: row.img_down ?? imgIdle,
        hp: row.hp,
        hpMax: row.hpMax ?? row.hp,
        mp: row.mp,
        mpMax: row.mpMax ?? row.mp,
        personalizado: Boolean(row.personalizado),
        estado: row.hp <= 0 ? 'down' : 'idle',
    }
}

export function viewInimigo(row) {
    const base = getInimigoBase(row.codigo) ?? FALLBACK
    const imgIdle = row.img_idle ?? base.img_padrao
    return {
        id: row.id,
        run_id: row.run_id,
        codigo: row.codigo,
        tipo: row.codigo,
        ordem: row.ordem ?? 0,
        nome: row.nome ?? base.nome_padrao,
        img_idle: imgIdle,
        img_act: row.img_act ?? imgIdle,
        hp: row.hp,
        hpMax: row.hpMax ?? row.hp,
        personalizado: Boolean(row.personalizado),
    }
}

export function viewSkill(row) {
    const base = getSkillBase(row.codigo) ?? FALLBACK
    return {
        id: row.id,
        codigo: row.codigo,
        ordem: row.ordem ?? 0,
        nome: row.nome ?? base.nome_padrao,
        img: row.img ?? base.img_padrao,
        dmg: row.dmg ?? base.dmg ?? 0,
        cost: row.cost ?? base.cost ?? 0,
        descricao: row.descricao ?? base.descricao ?? null,
        personalizado: Boolean(row.personalizado),
    }
}
