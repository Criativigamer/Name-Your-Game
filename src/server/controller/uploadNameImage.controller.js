import * as service from '../services/uploadNameImage.services.js'
import { sendError, getContaId } from '../utils/http.js'

export async function updatePersonagem(req, res) {
    try {
        return res.json(await service.editPersonagem(req.params.id, getContaId(req), req.body))
    } catch (err) { return sendError(res, err) }
}

export async function createSkill(req, res) {
    try {
        return res.status(201).json(await service.addSkill(getContaId(req), req.body))
    } catch (err) { return sendError(res, err) }
}

export async function updateSkill(req, res) {
    try {
        return res.json(await service.editSkill(req.params.id, getContaId(req), req.body))
    } catch (err) { return sendError(res, err) }
}
