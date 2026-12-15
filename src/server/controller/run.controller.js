import * as service from '../services/run.services.js'
import { sendError, getContaId } from '../utils/http.js'

export async function startRun(req, res) {
    try {
        console.log('contaId:', getContaId(req), '| auth:', req.headers.authorization?.slice(0, 20))
        return res.status(201).json(await service.createRun(getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function listRuns(req, res) {
    try {
        return res.json(await service.listRuns(getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function continueRun(req, res) {
    try {
        return res.json(await service.resumeRun(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function pauseRun(req, res) {
    try {
        return res.json(await service.pauseRun(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function resetRun(req, res) {
    try {
        return res.json(await service.resetRun(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function nextTurn(req, res) {
    try {
        return res.json(await service.nextTurn(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

// import {waveEnemys} from '../services/run.services.js'
// import {waveNumber} from '../repository/run.repository.js'
// import {contaId} from '../repository/run.repository.js'


// export async function wave(req, res){
//     try{
//         const enemys = await waveEnemys(waveNumber, contaId)

//         res.status(400)
//     }catch(erro){
//         res.error(erro)
//     }
// }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Traduz erros do service em resposta HTTP: { erro } é o campo que o api.js do front lê. */
function responderErro(res, e) {
    if (e.status) return res.status(e.status).json({ erro: e.message })
    console.error(e)
    return res.status(500).json({ erro: 'Erro interno do servidor.' })
}

/** GET /runs/:id — estado completo da run. */
export async function obter(req, res) {
    try {
        if (!UUID.test(req.params.id)) return res.status(404).json({ erro: 'Run não encontrada.' })
        res.json(await service.obterRun(req.contaId, req.params.id))
    } catch (e) {
        responderErro(res, e)
    }
}

/** POST /runs/:id/turno — body { personagemId, skillId }; resposta { run, eventos }. */
export async function jogarTurno(req, res) {
    try {
        const { personagemId, skillId } = req.body ?? {}
        if (!UUID.test(req.params.id)) return res.status(404).json({ erro: 'Run não encontrada.' })
        if (!UUID.test(personagemId ?? '') || !UUID.test(skillId ?? '')) {
            return res.status(400).json({ erro: 'Informe personagemId e skillId válidos.' })
        }
        res.json(await service.jogarTurno(req.contaId, req.params.id, { personagemId, skillId }))
    } catch (e) {
        responderErro(res, e)
    }
}