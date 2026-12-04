import * as service from '../services/enemy.services.js'
import { sendError, getContaId } from '../utils/http.js'

export async function createEnemy(req, res) {
    try {
        const { runId, codigo } = req.body ?? {}
        return res.status(201).json(await service.registerEnemy({ contaId: getContaId(req), runId, codigo }))
    } catch (err) { return sendError(res, err) }
}

export async function listEnemies(req, res) {
    try {
        return res.json(await service.listEnemies(req.params.runId, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function updateAparencia(req, res) {
    try {
        return res.json(await service.updateAparencia(req.params.id, getContaId(req), req.body, req.file))
    } catch (err) { return sendError(res, err) }
}

export async function enemyAct(req, res) {
    try {
        return res.json(await service.actEnemy(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}