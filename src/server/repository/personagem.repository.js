import { asc, eq, sql } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { personagem } from '../../database/schema/personagem.js'
import { run } from '../../database/schema/run.js'

export async function listPersonagensByRun(runId) {
    return db.select().from(personagem).where(eq(personagem.run_id, runId)).orderBy(personagem.id)
}

// Retorna { personagem, conta_id } para checar o dono via run
export async function findPersonagemComConta(id) {
    const [row] = await db
        .select({ personagem, conta_id: run.conta_id })
        .from(personagem)
        .innerJoin(run, eq(personagem.run_id, run.id))
        .where(eq(personagem.id, id))
        .limit(1)
    return row ?? null
}

export async function updatePersonagemById(id, data) {
    const [row] = await db.update(personagem).set(data).where(eq(personagem.id, id)).returning()
    return row
}

// `executor` é o próprio db ou o `tx` de db.transaction(): assim a mesma função
// funciona dentro e fora de uma transação.

/** Lista os personagens da run na ordem de tela (coluna `ordem`). */
export async function buscarPersonagensDaRun(runId, executor = db) {
    return executor
        .select()
        .from(personagem)
        .where(eq(personagem.run_id, runId))
        .orderBy(asc(personagem.ordem))
}

/** Grava hp e mp atuais de um personagem e devolve a linha atualizada. */
export async function atualizarStatus(personagemId, { hp, mp }, executor = db) {
    const [linha] = await executor
        .update(personagem)
        .set({ hp, mp })
        .where(eq(personagem.id, personagemId))
        .returning()
    return linha
}

/** Reset (UC006): devolve hp e mp de todos os personagens da run ao máximo, num único UPDATE. */
export async function restaurarStatusDaRun(runId, executor = db) {
    return executor
        .update(personagem)
        .set({ hp: sql`${personagem.hpMax}`, mp: sql`${personagem.mpMax}` })
        .where(eq(personagem.run_id, runId))
        .returning()
}