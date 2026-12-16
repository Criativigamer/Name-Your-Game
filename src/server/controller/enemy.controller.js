import * as service from '../services/enemy.services.js'
import { sendError, getContaId, isUuid } from '../utils/http.js'

export async function queryEnemies(req, res) {
    try {
        if (req.query.tipo) {
            return res.json(await service.buscarPorTipo(req.query.tipo, getContaId(req)))
        }
        if (req.query.runId) {
            if (!isUuid(req.query.runId)) return res.status(404).json({ erro: 'Run não encontrada.' })
            return res.json(await service.listEnemies(req.query.runId, getContaId(req)))
        }
        return res.status(400).json({ erro: 'Informe o parâmetro tipo ou runId.' })
    } catch (err) {
        return sendError(res, err)
    }
}

export async function listEnemies(req, res) {
    try {
        if (!isUuid(req.params.runId)) return res.status(404).json({ erro: 'Run não encontrada.' })
        return res.json(await service.listEnemies(req.params.runId, getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function createEnemy(req, res) {
    try {
        const runId = req.body?.run_id ?? req.body?.runId
        if (runId && !isUuid(runId)) return res.status(404).json({ erro: 'Run não encontrada.' })
        return res.status(201).json(await service.registerEnemy({
            contaId: getContaId(req),
            body: req.body,
            files: req.files,
        }))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function updateAparencia(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Inimigo não encontrado.' })
        return res.json(await service.updateAparencia(req.params.id, getContaId(req), req.body, req.files))
    } catch (err) {
        return sendError(res, err)
    }
}
