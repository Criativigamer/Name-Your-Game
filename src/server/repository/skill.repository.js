import { and, asc, eq, inArray, or } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { skill } from '../../database/schema/skill.js'
import { inimigo } from '../../database/schema/inimigo.js'
import { run } from '../../database/schema/run.js'

export async function findSkillsByPersonagem(personagemId, executor = db) {
    return executor
        .select()
        .from(skill)
        .where(eq(skill.personagem_id, personagemId))
        .orderBy(asc(skill.ordem), asc(skill.id))
}

export async function findSkillsByInimigo(inimigoId, executor = db) {
    return executor
        .select()
        .from(skill)
        .where(eq(skill.inimigo_id, inimigoId))
        .orderBy(asc(skill.ordem), asc(skill.id))
}

export async function findSkillById(id, executor = db) {
    const [row] = await executor.select().from(skill).where(eq(skill.id, id)).limit(1)
    return row ?? null
}

export async function updateSkillById(id, data, executor = db) {
    const [row] = await executor.update(skill).set(data).where(eq(skill.id, id)).returning()
    return row ?? null
}

export async function findInimigoComConta(id, executor = db) {
    const [row] = await executor
        .select({ inimigo, conta_id: run.conta_id })
        .from(inimigo)
        .innerJoin(run, eq(inimigo.run_id, run.id))
        .where(eq(inimigo.id, id))
        .limit(1)
    return row ?? null
}

/**
 * Busca de uma vez as skills de vários personagens e/ou inimigos, ordenadas por `ordem`.
 */
export async function buscarSkillsDosDonos({ personagemIds = [], inimigoIds = [] }, executor = db) {
    const condicoes = []
    if (personagemIds.length > 0) condicoes.push(inArray(skill.personagem_id, personagemIds))
    if (inimigoIds.length > 0) condicoes.push(inArray(skill.inimigo_id, inimigoIds))
    if (condicoes.length === 0) return []
    return executor
        .select()
        .from(skill)
        .where(or(...condicoes))
        .orderBy(asc(skill.ordem), asc(skill.id))
}

/** Busca a skill só se ela pertencer ao personagem informado. */
export async function buscarSkillDoPersonagem(skillId, personagemId, executor = db) {
    const [linha] = await executor
        .select()
        .from(skill)
        .where(and(eq(skill.id, skillId), eq(skill.personagem_id, personagemId)))
        .limit(1)
    return linha ?? null
}
