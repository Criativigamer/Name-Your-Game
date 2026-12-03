import { eq } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { skill } from '../../database/schema/skill.js'
import { inimigo } from '../../database/schema/inimigo.js'
import { run } from '../../database/schema/run.js'

export async function findSkillsByPersonagem(personagemId) {
    return db.select().from(skill).where(eq(skill.personagem_id, personagemId))
}

export async function findSkillsByInimigo(inimigoId) {
    return db.select().from(skill).where(eq(skill.inimigo_id, inimigoId))
}

export async function findSkillById(id) {
    const [row] = await db.select().from(skill).where(eq(skill.id, id)).limit(1)
    return row ?? null
}

export async function insertSkill(data) {
    const [row] = await db.insert(skill).values(data).returning()
    return row
}

export async function updateSkillById(id, data) {
    const [row] = await db.update(skill).set(data).where(eq(skill.id, id)).returning()
    return row
}

export async function deleteSkillById(id) {
    await db.delete(skill).where(eq(skill.id, id))
}

// Retorna { inimigo, conta_id } para checar o dono via run
export async function findInimigoComConta(id) {
    const [row] = await db
        .select({ inimigo, conta_id: run.conta_id })
        .from(inimigo)
        .innerJoin(run, eq(inimigo.run_id, run.id))
        .where(eq(inimigo.id, id))
        .limit(1)
    return row ?? null
}
