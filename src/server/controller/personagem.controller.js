import * as service from '../services/personagem.services.js'
import { sendError, getContaId } from '../utils/http.js'

export async function listPersonagens(req, res) {
    try {
        return res.json(await service.listByRun(req.params.runId, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function getPersonagem(req, res) {
    try {
        return res.json(await service.getPersonagem(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function updateAparencia(req, res) {
    try {
        return res.json(await service.updateAparencia(req.params.id, getContaId(req), req.body, req.file))
    } catch (err) { return sendError(res, err) }
}