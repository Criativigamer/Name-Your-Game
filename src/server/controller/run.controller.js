import * as service from '../services/run.services.js'
import { sendError, getContaId } from '../utils/http.js'

export async function startRun(req, res) {
    try {
        return res.status(201).json(await service.createRun(getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function listRuns(req, res) {
    try {
        return res.json(await service.listRuns(getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function continueRun(req, res) {
    try {
        return res.json(await service.resumeRun(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function pauseRun(req, res) {
    try {
        return res.json(await service.pauseRun(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function resetRun(req, res) {
    try {
        return res.json(await service.resetRun(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

export async function nextTurn(req, res) {
    try {
        return res.json(await service.nextTurn(req.params.id, getContaId(req)))
    } catch (err) { return sendError(res, err) }
}

// import {waveEnemys} from '../services/run.services.js'
// import {waveNumber} from '../repository/run.repository.js'
// import {contaId} from '../repository/run.repository.js'


// export async function wave(req, res){
//     try{
//         const enemys = await waveEnemys(waveNumber, contaId)

//         res.status(400)
//     }catch(erro){
//         res.error(erro)
//     }
// }