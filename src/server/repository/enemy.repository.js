import { and, asc, eq } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { inimigo } from '../../database/schema/inimigo.js'
import { run } from '../../database/schema/run.js'
import { skill } from '../../database/schema/skill.js'

export async function insertInimigo(data) {
    const [row] = await db.insert(inimigo).values(data).returning()
    return row
}

export async function findInimigoById(id) {
    const [row] = await db.select().from(inimigo).where(eq(inimigo.id, id)).limit(1)
    return row ?? null
}

export async function updateInimigoById(id, data) {
    const [row] = await db.update(inimigo).set(data).where(eq(inimigo.id, id)).returning()
    return row
}

// Modelo de personalização (RF003): inimigo já personalizado do mesmo tipo em qualquer run da conta
export async function findInimigoByCodigoAndConta(contaId, codigo) {
    const [row] = await db
        .select({ i: inimigo })
        .from(inimigo)
        .innerJoin(run, eq(inimigo.run_id, run.id))
        .where(and(eq(run.conta_id, contaId), eq(inimigo.codigo, codigo), eq(inimigo.personalizado, true)))
        .limit(1)
    return row?.i ?? null
}

export async function findSkillsByInimigo(inimigoId) {
    return db.select().from(skill).where(eq(skill.inimigo_id, inimigoId))
}

export async function insertSkills(lista) {
    return db.insert(skill).values(lista).returning()
} 

/** Lista os inimigos da run (o front usa o primeiro). */
export async function buscarInimigosDaRun(runId, executor = db) {
    return executor.select().from(inimigo).where(eq(inimigo.run_id, runId)).orderBy(asc(inimigo.id))
}