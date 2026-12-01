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

export async function createSkill(req, res) {
    try {
        return res.status(201).json(await service.createSkill(getContaId(req), req.body))
    } catch (err) { return sendError(res, err) }
}

export async function updateSkill(req, res) {
    try {
        return res.json(await service.updateSkill(req.params.id, getContaId(req), req.body))
    } catch (err) { return sendError(res, err) }
}

export async function deleteSkill(req, res) {
    try {
        await service.removeSkill(req.params.id, getContaId(req))
        return res.status(204).send()
    } catch (err) { return sendError(res, err) }
}

export async function useSkill(req, res) {
    try {
        return res.json(await service.useSkill(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}
