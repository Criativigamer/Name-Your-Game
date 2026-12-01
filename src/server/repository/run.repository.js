import { eq, inArray } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { run } from '../../database/schema/run.js'
import { conta } from "../../database/schema/conta.js" 
import { personagem } from '../../database/schema/personagem.js'
import { inimigo } from '../../database/schema/inimigo.js'
import { skill } from '../../database/schema/skill.js'

export async function insertRun(data) {
    const [row] = await db.insert(run).values(data).returning()
    return row
}

export async function insertPersonagens(lista) {
    return db.insert(personagem).values(lista).returning()
}

export async function findRunsByConta(contaId) {
    return db.select().from(run).where(eq(run.conta_id, contaId))
}

export async function findRunById(id) {
    const [row] = await db.select().from(run).where(eq(run.id, id)).limit(1)
    return row ?? null
}

export async function updateRunById(id, data) {
    const [row] = await db.update(run).set(data).where(eq(run.id, id)).returning()
    return row
}

// ordenado por id para a ordem de turno ser determinística
export async function findPersonagensByRun(runId) {
    return db.select().from(personagem).where(eq(personagem.run_id, runId)).orderBy(personagem.id)
}

export async function findInimigosByRun(runId) {
    return db.select().from(inimigo).where(eq(inimigo.run_id, runId)).orderBy(inimigo.id)
}

// Apaga skills, personagens e inimigos da run (atômico via batch do neon-http)
export async function resetRunData(runId) {
    const personagemIds = db.select({ id: personagem.id }).from(personagem).where(eq(personagem.run_id, runId))
    const inimigoIds = db.select({ id: inimigo.id }).from(inimigo).where(eq(inimigo.run_id, runId))

    await db.batch([
        db.delete(skill).where(inArray(skill.personagem_id, personagemIds)),
        db.delete(skill).where(inArray(skill.inimigo_id, inimigoIds)),
        db.delete(personagem).where(eq(personagem.run_id, runId)),
        db.delete(inimigo).where(eq(inimigo.run_id, runId)),
        db.update(run).set({ status: 'resetada', turnoAtual: 0 }).where(eq(run.id, runId))
    ])
}

export async function contaId(runId) {
  const [row] = await db.select({ contaId: conta.id }).from(run).innerJoin(conta, eq(run.contaId, conta.id)).where(eq(run.id, runId)).limit(1);

  return row ? row.contaId : null;
}

export async function waveNumber(runId) {  
    const [row] = await db.select({ turnoAtual: run.turnoAtual }).from(run).where(eq(run.id, runId)).limit(1);

  return row ? row.turnoAtual : null;
}