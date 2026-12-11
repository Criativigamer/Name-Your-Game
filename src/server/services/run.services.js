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

/** Cria um erro que o controller converte em resposta HTTP com este status. */
function erroHttp(status, mensagem) {
    return Object.assign(new Error(mensagem), { status })
}

/** Remove campos internos de uma skill e entrega só o que o front usa. */
function serializarSkill(s) {
    return { id: s.id, nome: s.nome, img: s.img, dmg: s.dmg, cost: s.cost, descricao: s.descricao }
}

/**
 * Monta o JSON que o frontend espera de GET /runs/:id e de POST /runs/:id/turno:
 * { id, status, iniciadaEm, turnoAtual, turno, resultado, personagens: [...], inimigo }
 * com as skills aninhadas em cada personagem/inimigo.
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
        personagens: personagens.map((p) => ({
            id: p.id,
            nome: p.nome,
            img_idle: p.img_idle,
            img_act: p.img_act,
            img_down: p.img_down,
            hp: p.hp,
            hpMax: p.hpMax,
            mp: p.mp,
            mpMax: p.mpMax,
            skills: skillsDe('personagem_id', p.id),
        })),
        inimigo: inimigo
            ? {
                  id: inimigo.id,
                  nome: inimigo.nome,
                  img_idle: inimigo.img_idle,
                  img_act: inimigo.img_act,
                  tipo: inimigo.tipo,
                  skills: skillsDe('inimigo_id', inimigo.id),
              }
            : null,
    }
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