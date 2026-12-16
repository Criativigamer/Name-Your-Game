import * as service from '../services/personagem.services.js'
import { sendError, getContaId, isUuid } from '../utils/http.js'

export async function listPersonagens(req, res) {
    try {
        if (!isUuid(req.params.runId)) return res.status(404).json({ erro: 'Run não encontrada.' })
        return res.json(await service.listByRun(req.params.runId, getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function getPersonagem(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Personagem não encontrado.' })
        return res.json(await service.getPersonagem(req.params.id, getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function updateAparencia(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Personagem não encontrado.' })
        return res.json(await service.updateAparencia(req.params.id, getContaId(req), req.body, req.files))
    } catch (err) {
        return sendError(res, err)
    }
}
