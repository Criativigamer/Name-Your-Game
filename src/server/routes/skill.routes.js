import express from 'express'
import {
    listSkills, getSkill, createSkill, updateSkill, deleteSkill, useSkill
} from '../controller/skill.controller.js'

const skillRouter = express.Router()

skillRouter.get('/owner/:ownerType/:ownerId', listSkills)
skillRouter.get('/:id', getSkill)
skillRouter.post('/', createSkill)
skillRouter.put('/:id', updateSkill)
skillRouter.delete('/:id', deleteSkill)
skillRouter.post('/:id/use', useSkill)

export default skillRouter
