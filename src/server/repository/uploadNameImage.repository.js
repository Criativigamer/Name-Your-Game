import { eq } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { personagem } from '../../database/schema/personagem.js'
import { inimigo } from '../../database/schema/inimigo.js'
import { run } from '../../database/schema/run.js'
import { skill } from '../../database/schema/skill.js'

// Retorna { dono, conta_id } para checar a quem o personagem pertence
export async function findPersonagemComConta(id) {
    const [row] = await db
        .select({ dono: personagem, conta_id: run.conta_id })
        .from(personagem)
        .innerJoin(run, eq(personagem.run_id, run.id))
        .where(eq(personagem.id, id))
        .limit(1)
    return row ?? null
}

export async function findInimigoComConta(id) {
    const [row] = await db
        .select({ dono: inimigo, conta_id: run.conta_id })
        .from(inimigo)
        .innerJoin(run, eq(inimigo.run_id, run.id))
        .where(eq(inimigo.id, id))
        .limit(1)
    return row ?? null
}

export async function updatePersonagemById(id, data) {
    const [row] = await db.update(personagem).set(data).where(eq(personagem.id, id)).returning()
    return row
}

export async function insertSkill(data) {
    const [row] = await db.insert(skill).values(data).returning()
    return row
}

export async function findSkillById(id) {
    const [row] = await db.select().from(skill).where(eq(skill.id, id)).limit(1)
    return row ?? null
}

export async function updateSkillById(id, data) {
    const [row] = await db.update(skill).set(data).where(eq(skill.id, id)).returning()
    return row
}
