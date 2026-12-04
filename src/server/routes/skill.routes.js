import express from 'express'
import { listSkills, getSkill, updateAparencia, useSkill } from '../controller/skill.controller.js'
import { uploadImagem } from '../utils/uploadImagem.js'

const skillRouter = express.Router()

skillRouter.get('/owner/:ownerType/:ownerId', listSkills)
skillRouter.get('/:id', getSkill)
skillRouter.put('/:id/aparencia', uploadImagem, updateAparencia)
skillRouter.post('/:id/use', useSkill)

export default skillRouter