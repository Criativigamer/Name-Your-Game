import express from 'express'
import { listPersonagens, getPersonagem, updateAparencia } from '../controller/personagem.controller.js'
import { uploadImagem } from '../utils/uploadImagem.js'

const personagemRouter = express.Router()

personagemRouter.get('/run/:runId', listPersonagens)
personagemRouter.get('/:id', getPersonagem)
personagemRouter.put('/:id/aparencia', uploadImagem, updateAparencia)

export default personagemRouter