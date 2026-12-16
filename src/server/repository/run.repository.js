import { eq, and, desc, inArray, sql } from 'drizzle-orm'
import { db } from '../../database/db.js'
import { run } from '../../database/schema/run.js'
import { personagem } from '../../database/schema/personagem.js'
import { inimigo } from '../../database/schema/inimigo.js'
import { skill } from '../../database/schema/skill.js'

/**
 * UC004 — grava run, personagens, inimigos e skills atomicamente via transação.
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

export async function findRunsByConta(contaId, executor = db) {
    return executor
        .select()
        .from(run)
        .where(eq(run.conta_id, contaId))
        .orderBy(desc(run.iniciadaEM), desc(run.id))
}

export async function buscarRunPorId(runId, executor = db) {
    const [linha] = await executor.select().from(run).where(eq(run.id, runId)).limit(1)
    return linha ?? null
}

/**
 * Busca a run SOMENTE se pertencer à conta (RF005).
 * travar: true faz SELECT ... FOR UPDATE para serializar jogadas concorrentes.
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

export async function updateRunById(id, data, executor = db) {
    const [row] = await executor.update(run).set(data).where(eq(run.id, id)).returning()
    return row ?? null
}

export async function atualizarTurno(runId, turnoAtual, executor = db) {
    await executor.update(run).set({ turnoAtual }).where(eq(run.id, runId))
}

/** Coleta todas as URLs de imagens enviadas na run (personagens, inimigos e skills). */
export async function findImagensByRun(runId, executor = db) {
    const personagensRows = await executor
        .select({
            id: personagem.id,
            img_idle: personagem.img_idle,
            img_act: personagem.img_act,
            img_down: personagem.img_down,
        })
        .from(personagem)
        .where(eq(personagem.run_id, runId))

    const inimigosRows = await executor
        .select({
            id: inimigo.id,
            img_idle: inimigo.img_idle,
            img_act: inimigo.img_act,
        })
        .from(inimigo)
        .where(eq(inimigo.run_id, runId))

    const pIds = personagensRows.map((r) => r.id)
    const iIds = inimigosRows.map((r) => r.id)

    const [skillsP, skillsI] = await Promise.all([
        pIds.length > 0
            ? executor.select({ img: skill.img }).from(skill).where(inArray(skill.personagem_id, pIds))
            : [],
        iIds.length > 0
            ? executor.select({ img: skill.img }).from(skill).where(inArray(skill.inimigo_id, iIds))
            : [],
    ])

    return [
        ...personagensRows.flatMap((p) => [p.img_idle, p.img_act, p.img_down]),
        ...inimigosRows.flatMap((i) => [i.img_idle, i.img_act]),
        ...skillsP.map((s) => s.img),
        ...skillsI.map((s) => s.img),
    ].filter(Boolean)
}

/**
 * UC006 — reseta uploads, restaura HP/MP máximos dos personagens,
 * recria o inimigo da onda 0 no padrão e marca a run como resetada (turno 0).
 */
export async function resetRunData(runId, { inimigoInicial, skillsInimigoInicial } = {}) {
    return db.transaction(async (tx) => {
        const pRows = await tx
            .select({ id: personagem.id })
            .from(personagem)
            .where(eq(personagem.run_id, runId))
        const iRows = await tx
            .select({ id: inimigo.id })
            .from(inimigo)
            .where(eq(inimigo.run_id, runId))

        const pIds = pRows.map((r) => r.id)
        const iIds = iRows.map((r) => r.id)

        if (iIds.length > 0) {
            await tx.delete(skill).where(inArray(skill.inimigo_id, iIds))
            await tx.delete(inimigo).where(eq(inimigo.run_id, runId))
        }

        if (pIds.length > 0) {
            await tx
                .update(skill)
                .set({ nome: null, img: null, personalizado: false })
                .where(inArray(skill.personagem_id, pIds))
        }

        await tx
            .update(personagem)
            .set({
                nome: null,
                img_idle: null,
                img_act: null,
                img_down: null,
                personalizado: false,
                hp: sql`${personagem.hpMax}`,
                mp: sql`${personagem.mpMax}`,
            })
            .where(eq(personagem.run_id, runId))

        if (inimigoInicial) {
            await tx.insert(inimigo).values(inimigoInicial)
            if (skillsInimigoInicial?.length > 0) {
                await tx.insert(skill).values(skillsInimigoInicial)
            }
        }

        const [atualizada] = await tx
            .update(run)
            .set({ status: 'resetada', turnoAtual: 0 })
            .where(eq(run.id, runId))
            .returning()

        return atualizada
    })
}
