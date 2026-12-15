import { db } from '../../database/db.js'
import {
    turnoDe,
    resultadoDaRun,
    podeUsarSkill,
    escolherAcaoDoInimigo,
} from '../utils/combate.js'
import * as runRepository from '../repository/run.repository.js'
import * as personagemRepository from '../repository/personagem.repository.js'
import * as enemyRepository from '../repository/enemy.repository.js'
import * as skillRepository from '../repository/skill.repository.js'
import {
    aplicarDanoAoPersonagem,
    gastarMpDoPersonagem,
    recuperarMpDosPersonagens,
} from './personagem.services.js'
import { randomUUID } from 'node:crypto'
import { PERSONAGENS, INIMIGOS, montarSkill, getPersonagemBase, getInimigoBase, getSkillBase } from '../catalog/index.js'

/** Cria um erro que o controller converte em resposta HTTP com este status. */
function erroHttp(status, mensagem) {
    return Object.assign(new Error(mensagem), { status })
}

/** Usa o valor personalizado do jogador; se ele não existir (null), cai no padrão do catálogo. */
function aplicarPadrao(valor, padrao) {
    return valor ?? padrao ?? null
}

/** Remove campos internos de uma skill e entrega só o que o front usa. */
/** Remove campos internos de uma skill e aplica o padrão do catálogo. */
function serializarSkill(s) {
    const base = getSkillBase(s.codigo)
    return {
        id: s.id,
        nome: aplicarPadrao(s.nome, base?.nome_padrao),
        img: aplicarPadrao(s.img, base?.img_padrao),
        dmg: s.dmg ?? base?.dmg ?? null,
        cost: s.cost ?? base?.cost ?? null,
        descricao: s.descricao ?? base?.descricao ?? null,
    }
}

/**
 * UC004 — cria uma run nova com os 3 personagens, 1 inimigo e as skills do catálogo.
 * Nomes e imagens começam nulos (= padrão do catálogo); o jogador personaliza depois.
 * Retorna o estado completo da run (mesmo formato de GET /runs/:id).
 */
export async function createRun(contaId) {
    if (!contaId) throw erroHttp(401, 'Conta não identificada.')

    const runId = randomUUID()
    const personagens = []
    const inimigos = []
    const skills = []

    for (const base of PERSONAGENS) {
        const id = randomUUID()
        personagens.push({
            id,
            run_id: runId,
            codigo: base.codigo,
            nome: null,
            img_idle: null,
            img_act: null,
            img_down: null,
            hp: base.hp,
            hpMax: base.hp,
            mp: base.mp,
            mpMax: base.mp,
            personalizado: false,
        })
        base.skills.forEach((codigoSkill, i) => {
            skills.push(montarSkill(codigoSkill, { personagem_id: id, ordem: i }))
        })
    }

    const baseInimigo = INIMIGOS[0]
    const inimigoId = randomUUID()
    inimigos.push({
        id: inimigoId,
        run_id: runId,
        codigo: baseInimigo.codigo,
        tipo: baseInimigo.codigo,
        nome: null,
        img_idle: null,
        img_act: null,
        personalizado: false,
    })
    baseInimigo.skills.forEach((codigoSkill, i) => {
        skills.push(montarSkill(codigoSkill, { inimigo_id: inimigoId, ordem: i }))
    })

    await runRepository.insertRunCompleta({
        run: {
            id: runId,
            conta_id: contaId,
            status: 'ativa',
            iniciadaEM: new Date().toISOString().slice(0, 10),
            turnoAtual: 0,
        },
        personagens,
        inimigos,
        skills,
    })

    return montarEstadoDaRun(runId)
}

/**
 * Monta o JSON que o front espera de GET /runs/:id e POST /runs/:id/turno.
 * Campos personalizados pelo jogador têm prioridade; o resto vem do catálogo.
 */
export function serializarRun({ run, personagens, inimigos, skills }) {
    const skillsDe = (campo, id) => skills.filter((s) => s[campo] === id).map(serializarSkill)
    const [inimigo] = inimigos

    return {
        id: run.id,
        status: run.status,
        iniciadaEm: run.iniciadaEM, // o front lê "iniciadaEm"; o schema grava "iniciadaEM"
        turnoAtual: run.turnoAtual,
        turno: turnoDe(run.turnoAtual),
        resultado: resultadoDaRun(personagens),
        personagens: personagens.map((p) => {
            const base = getPersonagemBase(p.codigo)
            const imgIdle = aplicarPadrao(p.img_idle, base?.img_padrao)
            return {
                id: p.id,
                nome: aplicarPadrao(p.nome, base?.nome_padrao),
                img_idle: imgIdle,
                img_act: aplicarPadrao(p.img_act, imgIdle),
                img_down: aplicarPadrao(p.img_down, imgIdle),
                hp: p.hp,
                hpMax: p.hpMax,
                mp: p.mp,
                mpMax: p.mpMax,
                skills: skillsDe('personagem_id', p.id),
            }
        }),
        inimigo: inimigo
            ? (() => {
                  const base = getInimigoBase(inimigo.codigo)
                  const imgIdle = aplicarPadrao(inimigo.img_idle, base?.img_padrao)
                  return {
                      id: inimigo.id,
                      nome: aplicarPadrao(inimigo.nome, base?.nome_padrao),
                      img_idle: imgIdle,
                      img_act: aplicarPadrao(inimigo.img_act, imgIdle),
                      tipo: inimigo.tipo,
                      skills: skillsDe('inimigo_id', inimigo.id),
                  }
              })()
            : null,
    }
}

export async function listRuns(contaId) {
    return runRepository.findRunsByConta(contaId)
}

/** Lê run + personagens + inimigo + skills e devolve o estado já serializado. */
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

/** UC005 — estado completo da run (GET /runs/:id), só se ela for da conta logada. */
export async function obterRun(contaId, runId) {
    const run = await runRepository.buscarRunDaConta(runId, contaId)
    if (!run) throw erroHttp(404, 'Run não encontrada.')
    return montarEstadoDaRun(runId)
}

/**
 * RF006 — resolve UMA rodada completa numa transação (tudo grava ou nada grava):
 *   1. valida: run da conta, run ativa, personagem/skill da run, turno, HP > 0, MP suficiente
 *   2. jogador: gasta o MP da skill
 *   3. inimigo (IA, RF004): sorteia skill e alvo vivo; o alvo perde HP
 *   4. fim da rodada: personagens vivos recuperam MP
 *   5. turnoAtual += 2 (mantém a paridade que o front usa para saber de quem é a vez)
 * Retorna { run, eventos } — formato esperado por run.service.js > jogarTurno do front.
 *
 * Requer um driver com suporte a transação (drizzle neon-serverless com Pool;
 * o neon-http NÃO suporta db.transaction).
 */
export async function jogarTurno(contaId, runId, { personagemId, skillId }) {
    return db.transaction(async (tx) => {
        const run = await runRepository.buscarRunDaConta(runId, contaId, { executor: tx, travar: true })
        if (!run) throw erroHttp(404, 'Run não encontrada.')
        if (run.status !== 'ativa') throw erroHttp(409, 'Esta run não está ativa.')

        let personagens = await personagemRepository.buscarPersonagensDaRun(runId, tx)
        const ator = personagens.find((p) => p.id === personagemId)
        if (!ator) throw erroHttp(404, 'Personagem não pertence a esta run.')

        const skill = await skillRepository.buscarSkillDoPersonagem(skillId, personagemId, tx)
        if (!skill) throw erroHttp(404, 'Skill não pertence a este personagem.')

        const permissao = podeUsarSkill({ turnoAtual: run.turnoAtual, personagens, personagem: ator, skill })
        if (!permissao.ok) throw erroHttp(409, permissao.motivo)

        const substituir = (novo) => personagens.map((p) => (p.id === novo.id ? novo : p))
        const eventos = []

        // 2. jogador
        const atorPago = await gastarMpDoPersonagem(ator, skill.cost, tx)
        personagens = substituir(atorPago)
        eventos.push({ lado: 'personagem', atorId: ator.id, skillId: skill.id, dano: skill.dmg ?? 0 })
        // PENDENTE: aplicar skill.dmg ao inimigo. Depende de a tabela `inimigo` ter hp/hpMax
        // (hoje não tem), então o jogador ainda não consegue vencer a run.

        // 3. inimigo
        const [inimigo] = await enemyRepository.buscarInimigosDaRun(runId, tx)
        if (inimigo) {
            const skillsDoInimigo = await skillRepository.buscarSkillsDosDonos({ inimigoIds: [inimigo.id] }, tx)
            const acao = escolherAcaoDoInimigo({ skills: skillsDoInimigo, personagens })
            if (acao) {
                const { personagem: alvo, danoCausado } = await aplicarDanoAoPersonagem(acao.alvo, acao.skill.dmg, tx)
                personagens = substituir(alvo)
                eventos.push({
                    lado: 'inimigo',
                    atorId: inimigo.id,
                    skillId: acao.skill.id,
                    alvoId: alvo.id,
                    dano: danoCausado,
                })
            }
        }

        // 4 e 5. fim da rodada
        await recuperarMpDosPersonagens(personagens, tx)
        await runRepository.atualizarTurno(runId, run.turnoAtual + 2, tx)

        return { run: await montarEstadoDaRun(runId, tx), eventos }
    })
}