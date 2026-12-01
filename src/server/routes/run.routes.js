import express from 'express'
import {
    startRun, listRuns, continueRun, pauseRun, resetRun, nextTurn
} from '../controller/run.controller.js'

const runRouter = express.Router()

runRouter.post('/', startRun)
runRouter.get('/', listRuns)
runRouter.post('/:id/continue', continueRun)
runRouter.patch('/:id/pause', pauseRun)
runRouter.post('/:id/reset', resetRun)
runRouter.post('/:id/next-turn', nextTurn)

export default runRouter