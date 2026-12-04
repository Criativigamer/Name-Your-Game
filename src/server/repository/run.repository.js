import { eq, inArray } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { run } from '../../database/schema/run.js'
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

export async function insertSkills(lista) {
    return db.insert(skill).values(lista).returning()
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

export async function updatePersonagemStats(id, { hp, mp }) {
    await db.update(personagem).set({ hp, mp }).where(eq(personagem.id, id))
}

// ordenado por id para a ordem de turno ser determinística
export async function findPersonagensByRun(runId) {
    return db.select().from(personagem).where(eq(personagem.run_id, runId)).orderBy(personagem.id)
}

export async function findInimigosByRun(runId) {
    return db.select().from(inimigo).where(eq(inimigo.run_id, runId)).orderBy(inimigo.id)
}

// Todas as imagens enviadas na run (para apagar os arquivos no reset)
export async function findImagensByRun(runId) {
    const pIds = db.select({ id: personagem.id }).from(personagem).where(eq(personagem.run_id, runId))
    const iIds = db.select({ id: inimigo.id }).from(inimigo).where(eq(inimigo.run_id, runId))
    const listas = await Promise.all([
        db.select({ img: personagem.img }).from(personagem).where(eq(personagem.run_id, runId)),
        db.select({ img: inimigo.img }).from(inimigo).where(eq(inimigo.run_id, runId)),
        db.select({ img: skill.img }).from(skill).where(inArray(skill.personagem_id, pIds)),
        db.select({ img: skill.img }).from(skill).where(inArray(skill.inimigo_id, iIds))
    ])
    return listas.flat().map((r) => r.img).filter(Boolean)
}

// UC006: inimigos somem; personagens e skills voltam ao nome/imagem padrão (atômico via batch)
export async function resetRunData(runId) {
    const pIds = db.select({ id: personagem.id }).from(personagem).where(eq(personagem.run_id, runId))
    const iIds = db.select({ id: inimigo.id }).from(inimigo).where(eq(inimigo.run_id, runId))
    const padrao = { nome: null, img: null, personalizado: false }

    await db.batch([
        db.delete(skill).where(inArray(skill.inimigo_id, iIds)),
        db.delete(inimigo).where(eq(inimigo.run_id, runId)),
        db.update(skill).set(padrao).where(inArray(skill.personagem_id, pIds)),
        db.update(personagem).set(padrao).where(eq(personagem.run_id, runId)),
        db.update(run).set({ status: 'resetada', turnoAtual: 0 }).where(eq(run.id, runId))
    ])
}