import express from 'express'
import {
    startRun,
    listRuns,
    obter,
    jogarTurno,
    continueRun,
    pauseRun,
    resetRun,
} from '../controller/run.controller.js'

const runRouter = express.Router()

runRouter.post('/', startRun)
runRouter.get('/', listRuns)
runRouter.get('/:id', obter)
runRouter.post('/:id/turno', jogarTurno)
runRouter.post('/:id/continue', continueRun)
runRouter.patch('/:id/pause', pauseRun)
runRouter.post('/:id/reset', resetRun)

export default runRouter
