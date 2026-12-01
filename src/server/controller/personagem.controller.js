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

export async function updatePersonagem(req, res) {
    try {
        return res.json(await service.updateProfile(req.params.id, getContaId(req), req.body))
    } catch (err) { return sendError(res, err) }
}

export async function changeStats(req, res) {
    try {
        return res.json(await service.applyStats(req.params.id, getContaId(req), req.body))
    } catch (err) { return sendError(res, err) }
}
