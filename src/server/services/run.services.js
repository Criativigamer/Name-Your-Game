import { randomUUID } from 'node:crypto'
import { db } from '../../database/db.js'
import {
    turnoDe,
    resultadoDaRun,
    podeUsarSkill,
    aplicarDano,
    escolherAcaoDoInimigo,
} from '../utils/combate.js'
import { httpError } from '../utils/http.js'
import { copiarImagem, removerImagem } from '../utils/imagem.js'
import { viewPersonagem, viewInimigo, viewSkill } from '../utils/aparencia.js'
import * as runRepository from '../repository/run.repository.js'
import * as personagemRepository from '../repository/personagem.repository.js'
import * as enemyRepository from '../repository/enemy.repository.js'
import * as skillRepository from '../repository/skill.repository.js'
import {
    aplicarDanoAoPersonagem,
    gastarMpDoPersonagem,
    recuperarMpDosPersonagens,
} from './personagem.services.js'
import { PERSONAGENS, INIMIGOS, montarSkill } from '../catalog/index.js'

async function assertRunOwner(runId, contaId, executor = db) {
    if (!contaId) throw httpError(401, 'Conta não identificada.')
    const run = await runRepository.buscarRunPorId(runId, executor)
    if (!run) throw httpError(404, 'Run não encontrada.')
    if (run.conta_id !== contaId) throw httpError(403, 'Esta run não pertence à sua conta.')
    return run
}

/**
 * Monta um inimigo de uma onda do catálogo, opcionalmente reutilizando
 * a personalização salva da conta para aquele código (RF003).
 */
async function montarInimigoDaOnda(contaId, runId, ordem, executor = db, reutilizar = true) {
    const base = INIMIGOS[ordem]
    const inimigoId = randomUUID()
    const arquivosCopiados = []

    const modelo = reutilizar
        ? await enemyRepository.findInimigoByCodigoAndConta(contaId, base.codigo, executor)
        : null
    const skillsModelo = modelo
        ? await enemyRepository.findSkillsByInimigo(modelo.id, executor)
        : []

    let imgIdle = null
    let imgAct = null
    if (modelo?.img_idle) {
        imgIdle = await copiarImagem(contaId, modelo.img_idle)
        if (imgIdle) arquivosCopiados.push(imgIdle)
    }
    if (modelo?.img_act) {
        imgAct = await copiarImagem(contaId, modelo.img_act)
        if (imgAct) arquivosCopiados.push(imgAct)
    }

    const inimigo = {
        id: inimigoId,
        run_id: runId,
        codigo: base.codigo,
        nome: modelo?.nome ?? null,
        img_idle: imgIdle,
        img_act: imgAct,
        personalizado: Boolean(modelo),
        ordem,
        hp: base.hp,
        hpMax: base.hp,
    }

    const skills = []
    for (let i = 0; i < base.skills.length; i++) {
        const codigoSkill = base.skills[i]
        const m = skillsModelo.find((s) => s.codigo === codigoSkill)
        let imgSkill = null
        if (m?.img) {
            imgSkill = await copiarImagem(contaId, m.img)
            if (imgSkill) arquivosCopiados.push(imgSkill)
        }
        skills.push(
            montarSkill(codigoSkill, {
                inimigo_id: inimigoId,
                ordem: i,
                nome: m?.nome ?? null,
                img: imgSkill,
                personalizado: Boolean(m?.personalizado),
            })
        )
    }

    return { inimigo, skills, arquivosCopiados }
}

/**
 * Serializa o estado completo da run para o frontend (GET /run/:id, POST /run, POST /run/:id/turno).
 */
export function serializarRun({ run, personagens, inimigos, skills }) {
    const skillsDe = (campo, id) => skills.filter((s) => s[campo] === id).map(viewSkill)
    const inimigoAtivo = inimigos.find((i) => i.hp > 0) ?? inimigos[inimigos.length - 1] ?? null
    const totalOndas = INIMIGOS.length
    const ondaAtual = inimigoAtivo ? Math.min(inimigoAtivo.ordem + 1, totalOndas) : 0

    return {
        id: run.id,
        status: run.status,
        iniciadaEm: run.iniciadaEM,
        turnoAtual: run.turnoAtual,
        turno: turnoDe(run.turnoAtual),
        resultado: resultadoDaRun(personagens, inimigos, totalOndas),
        ondaAtual,
        totalOndas,
        personagens: personagens.map((p) => ({
            ...viewPersonagem(p),
            skills: skillsDe('personagem_id', p.id),
        })),
        inimigo: inimigoAtivo
            ? {
                  ...viewInimigo(inimigoAtivo),
                  skills: skillsDe('inimigo_id', inimigoAtivo.id),
              }
            : null,
    }
}

/** Lê run + personagens + inimigos + skills e devolve o estado já serializado. */
export async function montarEstadoDaRun(runId, executor = db) {
    const run = await runRepository.buscarRunPorId(runId, executor)
    const personagens = await personagemRepository.buscarPersonagensDaRun(runId, executor)
    const inimigos = await enemyRepository.buscarInimigosDaRun(runId, executor)
    const skills = await skillRepository.buscarSkillsDosDonos(
        { personagemIds: personagens.map((p) => p.id), inimigoIds: inimigos.map((i) => i.id) },
        executor
    )
    return serializarRun({ run, personagens, inimigos, skills })
}

/**
 * UC004 — cria uma run nova com os 3 personagens (3 skills cada) e o inimigo da onda 0
 * (reutilizando personalização da conta, se houver — RF003).
 */
export async function createRun(contaId) {
    if (!contaId) throw httpError(401, 'Conta não identificada.')

    const runId = randomUUID()
    const personagens = []
    const skills = []

    PERSONAGENS.forEach((base, ordem) => {
        const id = randomUUID()
        personagens.push({
            id,
            run_id: runId,
            codigo: base.codigo,
            nome: null,
            img_idle: null,
            img_act: null,
            img_down: null,
            personalizado: false,
            ordem,
            hp: base.hp,
            hpMax: base.hp,
            mp: base.mp,
            mpMax: base.mp,
        })
        base.skills.forEach((codigoSkill, i) => {
            skills.push(montarSkill(codigoSkill, { personagem_id: id, ordem: i }))
        })
    })

    const { inimigo: inimigoInicial, skills: skillsInimigo, arquivosCopiados } =
        await montarInimigoDaOnda(contaId, runId, 0, db, true)

    try {
        await runRepository.insertRunCompleta({
            run: {
                id: runId,
                conta_id: contaId,
                status: 'ativa',
                iniciadaEM: new Date().toISOString().slice(0, 10),
                turnoAtual: 0,
            },
            personagens,
            inimigos: [inimigoInicial],
            skills: [...skills, ...skillsInimigo],
        })
    } catch (err) {
        await Promise.all(arquivosCopiados.map((u) => removerImagem(contaId, u)))
        throw err
    }

    return montarEstadoDaRun(runId)
}

/** Lista as runs da conta com `iniciadaEm` padronizado. */
export async function listRuns(contaId) {
    if (!contaId) throw httpError(401, 'Conta não identificada.')
    const rows = await runRepository.findRunsByConta(contaId)
    return rows.map((r) => ({
        id: r.id,
        status: r.status,
        iniciadaEm: r.iniciadaEM,
        turnoAtual: r.turnoAtual,
    }))
}

/** UC005 — estado completo da run (GET /run/:id), restrito à conta logada. */
export async function obterRun(contaId, runId) {
    await assertRunOwner(runId, contaId)
    return montarEstadoDaRun(runId)
}

/** UC005 — reativa uma run pausada ou resetada e devolve o estado completo. */
export async function resumeRun(runId, contaId) {
    const run = await assertRunOwner(runId, contaId)
    if (run.status !== 'ativa') {
        await runRepository.updateRunById(runId, { status: 'ativa' })
    }
    return montarEstadoDaRun(runId)
}

/** Pausa uma run da conta. */
export async function pauseRun(runId, contaId) {
    await assertRunOwner(runId, contaId)
    await runRepository.updateRunById(runId, { status: 'pausada' })
    return montarEstadoDaRun(runId)
}

/**
 * UC006 / RF007 — reseta a run ao estado padrão:
 * captura imagens enviadas -> reseta banco (restaurando HP/MP e onda 0 padrão) -> apaga arquivos no disco.
 */
export async function resetRun(runId, contaId) {
    await assertRunOwner(runId, contaId)
    const imagens = await runRepository.findImagensByRun(runId)

    const { inimigo: inimigoInicial, skills: skillsInimigoInicial } =
        await montarInimigoDaOnda(contaId, runId, 0, db, false)

    await runRepository.resetRunData(runId, { inimigoInicial, skillsInimigoInicial })
    await Promise.all(imagens.map((u) => removerImagem(contaId, u)))

    return montarEstadoDaRun(runId)
}

/**
 * RF006 — resolve UMA rodada completa numa transação atômica:
 *   1. valida run da conta, run ativa, personagem/skill, turno, HP > 0, MP suficiente
 *   2. jogador gasta MP e aplica dano ao inimigo ativo
 *   3. se inimigo chega a HP 0: avança para a próxima onda (com RF003) ou finaliza com vitória
 *   4. se inimigo sobrevive: IA (RF004) sorteia skill e alvo vivo e aplica dano
 *   5. personagens vivos recuperam MP e turnoAtual += 2
 */
export async function jogarTurno(contaId, runId, { personagemId, skillId }) {
    if (!contaId) throw httpError(401, 'Conta não identificada.')
    const arquivosCopiados = []

    try {
        return await db.transaction(async (tx) => {
            let run = await runRepository.buscarRunDaConta(runId, contaId, { executor: tx, travar: true })
            if (!run) {
                const existente = await runRepository.buscarRunPorId(runId, tx)
                if (existente) throw httpError(403, 'Esta run não pertence à sua conta.')
                throw httpError(404, 'Run não encontrada.')
            }
            if (run.status !== 'ativa') throw httpError(409, 'Esta run não está ativa.')

            let personagens = await personagemRepository.buscarPersonagensDaRun(runId, tx)
            const inimigos = await enemyRepository.buscarInimigosDaRun(runId, tx)

            const ator = personagens.find((p) => p.id === personagemId)
            if (!ator) throw httpError(404, 'Personagem não pertence a esta run.')

            const skill = await skillRepository.buscarSkillDoPersonagem(skillId, personagemId, tx)
            if (!skill) throw httpError(404, 'Skill não pertence a este personagem.')

            const permissao = podeUsarSkill({
                turnoAtual: run.turnoAtual,
                personagens,
                personagem: ator,
                skill,
                inimigos,
                totalOndas: INIMIGOS.length,
            })
            if (!permissao.ok) throw httpError(409, permissao.motivo)

            const inimigoAtivo = inimigos.find((i) => i.hp > 0)
            if (!inimigoAtivo) throw httpError(409, 'Não há inimigo ativo nesta run.')

            const substituir = (novo) => personagens.map((p) => (p.id === novo.id ? novo : p))
            const eventos = []

            // 1. Ação do jogador: paga MP e causa dano ao inimigo ativo
            const atorPago = await gastarMpDoPersonagem(ator, skill.cost, tx)
            personagens = substituir(atorPago)

            const { hp: hpInimigo, danoCausado } = aplicarDano(inimigoAtivo, skill.dmg)
            await enemyRepository.atualizarHpInimigo(inimigoAtivo.id, hpInimigo, tx)
            eventos.push({
                lado: 'personagem',
                atorId: ator.id,
                skillId: skill.id,
                alvoId: inimigoAtivo.id,
                dano: danoCausado,
            })

            // 2. Derrota do inimigo / próxima onda OU contra-ataque da IA
            if (hpInimigo <= 0) {
                const proximaOrdem = inimigoAtivo.ordem + 1
                const jaExisteProxima = inimigos.some((i) => i.ordem === proximaOrdem)
                if (proximaOrdem < INIMIGOS.length && !jaExisteProxima) {
                    const prox = await montarInimigoDaOnda(contaId, runId, proximaOrdem, tx, true)
                    arquivosCopiados.push(...prox.arquivosCopiados)
                    await enemyRepository.insertInimigo(prox.inimigo, tx)
                    await enemyRepository.insertSkills(prox.skills, tx)
                }
            } else {
                const skillsDoInimigo = await skillRepository.buscarSkillsDosDonos(
                    { inimigoIds: [inimigoAtivo.id] },
                    tx
                )
                const acao = escolherAcaoDoInimigo({ skills: skillsDoInimigo, personagens })
                if (acao) {
                    const { personagem: alvo, danoCausado: danoInimigo } =
                        await aplicarDanoAoPersonagem(acao.alvo, acao.skill.dmg, tx)
                    personagens = substituir(alvo)
                    eventos.push({
                        lado: 'inimigo',
                        atorId: inimigoAtivo.id,
                        skillId: acao.skill.id,
                        alvoId: alvo.id,
                        dano: danoInimigo,
                    })
                }
            }

            // 3. Fim da rodada: recuperação de MP e avanço de turno
            await recuperarMpDosPersonagens(personagens, tx)
            await runRepository.atualizarTurno(runId, run.turnoAtual + 2, tx)

            return { run: await montarEstadoDaRun(runId, tx), eventos }
        })
    } catch (err) {
        await Promise.all(arquivosCopiados.map((u) => removerImagem(contaId, u)))
        throw err
    }
}
