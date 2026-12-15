import { PERSONAGENS } from './personagens.js'
import { INIMIGOS } from './inimigos.js'
import { SKILLS } from './skills.js'

const porCodigo = (lista) => new Map(lista.map((i) => [i.codigo, i]))
const P = porCodigo(PERSONAGENS)
const I = porCodigo(INIMIGOS)
const S = porCodigo(SKILLS)

export { PERSONAGENS, INIMIGOS, SKILLS }
export const getPersonagemBase = (codigo) => P.get(codigo) ?? null
export const getInimigoBase = (codigo) => I.get(codigo) ?? null
export const getSkillBase = (codigo) => S.get(codigo) ?? null

// Linha de skill pronta para insert: stats vêm do catálogo, aparência começa no padrão
export function montarSkill(codigo, dono) {
    const b = getSkillBase(codigo)
    return {
        codigo, dmg: b.dmg, cost: b.cost, descricao: b.descricao,
        nome: null, img: null, personalizado: false, ordem: 0, ...dono
    }
}
