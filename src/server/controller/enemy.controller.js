import * as service from '../services/enemy.services.js'
import { sendError, getContaId } from '../utils/http.js'

export async function createEnemy(req, res) {
    try {
        const resultado = await service.registerEnemy({ ...req.body, contaId: getContaId(req) })
        return res.status(201).json(resultado)
    } catch (err) { return sendError(res, err) }
}

export async function listEnemies(req, res) {
    try {
        return res.json(await service.listEnemies(req.params.runId, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function enemyAct(req, res) {
    try {
        return res.json(await service.actEnemy(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}
