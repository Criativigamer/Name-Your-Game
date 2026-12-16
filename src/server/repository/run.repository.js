import { eq, and, inArray } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { run } from '../../database/schema/run.js'
import { personagem } from '../../database/schema/personagem.js'
import { inimigo } from '../../database/schema/inimigo.js'
import { skill } from '../../database/schema/skill.js'

export async function insertRun(data) {
    const [row] = await db.insert(run).values(data).returning()
    return row
}

/**
 * UC004 — grava run, personagens, inimigos e skills de uma vez (atômico via batch).
 * A ordem importa: as FKs exigem run → personagens/inimigos → skills.
 * Retorna a run criada.
 */
export async function insertRunCompleta({ run: dadosRun, personagens, inimigos, skills }) {
    return db.transaction(async (tx) => {
        const [novaRun] = await tx.insert(run).values(dadosRun).returning()
        if (personagens.length > 0) await tx.insert(personagem).values(personagens)
        if (inimigos.length > 0) await tx.insert(inimigo).values(inimigos)
        if (skills.length > 0) await tx.insert(skill).values(skills)
        return novaRun
    })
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

/**
 * Busca a run SOMENTE se pertencer à conta (RF005: nada vaza entre contas).
 * travar: true faz SELECT ... FOR UPDATE, então duas jogadas simultâneas da mesma
 * run (duas abas) são executadas uma depois da outra, nunca ao mesmo tempo.
 */
export async function buscarRunDaConta(runId, contaId, { executor = db, travar = false } = {}) {
    let consulta = executor
        .select()
        .from(run)
        .where(and(eq(run.id, runId), eq(run.conta_id, contaId)))
    if (travar) consulta = consulta.for('update')
    const [linha] = await consulta
    return linha ?? null
}

/** Busca a run pelo id, sem checar a conta (use só depois de já ter autorizado). */
export async function buscarRunPorId(runId, executor = db) {
    const [linha] = await executor.select().from(run).where(eq(run.id, runId))
    return linha ?? null
}

/** Grava o novo contador de turno da run. */
export async function atualizarTurno(runId, turnoAtual, executor = db) {
    await executor.update(run).set({ turnoAtual }).where(eq(run.id, runId))
}