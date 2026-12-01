import express from 'express'
import {
    listPersonagens, getPersonagem, updatePersonagem, changeStats
} from '../controller/personagem.controller.js'

const personagemRouter = express.Router()

personagemRouter.get('/run/:runId', listPersonagens)
personagemRouter.get('/:id', getPersonagem)
personagemRouter.put('/:id', updatePersonagem)
personagemRouter.patch('/:id/stats', changeStats)

export default personagemRouter
