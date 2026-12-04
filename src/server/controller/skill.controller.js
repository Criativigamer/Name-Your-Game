import * as service from '../services/skill.services.js'
import { sendError, getContaId } from '../utils/http.js'

export async function listSkills(req, res) {
    try {
        const { ownerType, ownerId } = req.params
        return res.json(await service.listByOwner(ownerType, ownerId, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function getSkill(req, res) {
    try {
        return res.json(await service.getSkill(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function updateAparencia(req, res) {
    try {
        return res.json(await service.updateAparencia(req.params.id, getContaId(req), req.body, req.file))
    } catch (err) { return sendError(res, err) }
}

export async function useSkill(req, res) {
    try {
        return res.json(await service.useSkill(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}