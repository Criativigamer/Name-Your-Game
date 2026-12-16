import express from 'express'
import { listSkills, getSkill, updateAparencia } from '../controller/skill.controller.js'
import { uploadSkill } from '../utils/uploadImagem.js'

const skillRouter = express.Router()

skillRouter.get('/owner/:ownerType/:ownerId', listSkills)
skillRouter.get('/:id', getSkill)
skillRouter.patch('/:id', uploadSkill, updateAparencia)

export default skillRouter
