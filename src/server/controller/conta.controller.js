import { registerUser, authenticate } from '../services/conta.services.js'
import { sendError } from '../utils/http.js'

export async function createUser(req, res) {
    try {
        const conta = await registerUser(req.body)
        return res.status(201).json(conta)
    } catch (err) {
        return sendError(res, err)
    }
}

export async function signIn(req, res) {
    try {
        const conta = await authenticate(req.body)
        return res.status(200).json(conta)
    } catch (err) {
        return sendError(res, err)
    }
}
