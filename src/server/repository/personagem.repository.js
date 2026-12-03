import { eq } from 'drizzle-orm'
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
