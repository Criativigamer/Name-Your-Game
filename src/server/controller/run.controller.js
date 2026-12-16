import * as service from '../services/run.services.js'
import { sendError, getContaId, isUuid } from '../utils/http.js'

export async function startRun(req, res) {
    try {
        return res.status(201).json(await service.createRun(getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function listRuns(req, res) {
    try {
        return res.json(await service.listRuns(getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function obter(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Run não encontrada.' })
        return res.json(await service.obterRun(getContaId(req), req.params.id))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function continueRun(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Run não encontrada.' })
        return res.json(await service.resumeRun(req.params.id, getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function pauseRun(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Run não encontrada.' })
        return res.json(await service.pauseRun(req.params.id, getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function resetRun(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Run não encontrada.' })
        return res.json(await service.resetRun(req.params.id, getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

/** POST /run/:id/turno — body { personagemId, skillId }; resposta { run, eventos }. */
export async function jogarTurno(req, res) {
    try {
        const { personagemId, skillId } = req.body ?? {}
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Run não encontrada.' })
        if (!isUuid(personagemId) || !isUuid(skillId)) {
            return res.status(400).json({ erro: 'Informe personagemId e skillId válidos.' })
        }
        return res.json(await service.jogarTurno(getContaId(req), req.params.id, { personagemId, skillId }))
    } catch (err) {
        return sendError(res, err)
    }
}
