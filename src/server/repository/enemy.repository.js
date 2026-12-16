import { and, asc, desc, eq } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { inimigo } from '../../database/schema/inimigo.js'
import { run } from '../../database/schema/run.js'
import { skill } from '../../database/schema/skill.js'

export async function insertInimigo(data, executor = db) {
    const [row] = await executor.insert(inimigo).values(data).returning()
    return row
}

export async function findInimigoById(id, executor = db) {
    const [row] = await executor.select().from(inimigo).where(eq(inimigo.id, id)).limit(1)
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

export async function updateInimigoById(id, data, executor = db) {
    const [row] = await executor
        .update(inimigo)
        .set(data)
        .where(eq(inimigo.id, id))
        .returning()
    return row ?? null
}

export async function atualizarHpInimigo(inimigoId, hp, executor = db) {
    const [row] = await executor
        .update(inimigo)
        .set({ hp })
        .where(eq(inimigo.id, inimigoId))
        .returning()
    return row ?? null
}

/**
 * Modelo de personalização (RF003): busca o inimigo personalizado mais recente
 * do mesmo tipo (`codigo`) em qualquer run da conta.
 */
export async function findInimigoByCodigoAndConta(contaId, codigo, executor = db) {
    const [row] = await executor
        .select({ i: inimigo })
        .from(inimigo)
        .innerJoin(run, eq(inimigo.run_id, run.id))
        .where(and(eq(run.conta_id, contaId), eq(inimigo.codigo, codigo), eq(inimigo.personalizado, true)))
        .orderBy(desc(run.iniciadaEM), desc(inimigo.ordem), desc(inimigo.id))
        .limit(1)
    return row?.i ?? null
}

/** Lista os inimigos da run na ordem das ondas. */
export async function buscarInimigosDaRun(runId, executor = db) {
    return executor
        .select()
        .from(inimigo)
        .where(eq(inimigo.run_id, runId))
        .orderBy(asc(inimigo.ordem), asc(inimigo.id))
}

export async function findSkillsByInimigo(inimigoId, executor = db) {
    return executor
        .select()
        .from(skill)
        .where(eq(skill.inimigo_id, inimigoId))
        .orderBy(asc(skill.ordem), asc(skill.id))
}

export async function insertSkills(lista, executor = db) {
    if (!lista.length) return []
    return executor.insert(skill).values(lista).returning()
}
