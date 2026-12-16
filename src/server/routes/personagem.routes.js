import express from 'express'
import { listPersonagens, getPersonagem, updateAparencia } from '../controller/personagem.controller.js'
import { uploadPersonagem } from '../utils/uploadImagem.js'

const personagemRouter = express.Router()

personagemRouter.get('/run/:runId', listPersonagens)
personagemRouter.get('/:id', getPersonagem)
personagemRouter.patch('/:id', uploadPersonagem, updateAparencia)

export default personagemRouter
