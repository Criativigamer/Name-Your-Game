import * as service from '../services/skill.services.js'
import { sendError, getContaId, isUuid } from '../utils/http.js'

export async function listSkills(req, res) {
    try {
        const { ownerType, ownerId } = req.params
        if (!isUuid(ownerId)) return res.status(404).json({ erro: 'Recurso não encontrado.' })
        return res.json(await service.listByOwner(ownerType, ownerId, getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function getSkill(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Skill não encontrada.' })
        return res.json(await service.getSkill(req.params.id, getContaId(req)))
    } catch (err) {
        return sendError(res, err)
    }
}

export async function updateAparencia(req, res) {
    try {
        if (!isUuid(req.params.id)) return res.status(404).json({ erro: 'Skill não encontrada.' })
        return res.json(await service.updateAparencia(req.params.id, getContaId(req), req.body, req.files))
    } catch (err) {
        return sendError(res, err)
    }
}
