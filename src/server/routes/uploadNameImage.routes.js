import express from 'express'
import {
    updatePersonagem, createSkill, updateSkill
} from '../controller/uploadNameImage.controller.js'

const uploadNameImageRouter = express.Router()

uploadNameImageRouter.put('/personagem/:id', updatePersonagem)
uploadNameImageRouter.post('/skill', createSkill)
uploadNameImageRouter.put('/skill/:id', updateSkill)

export default uploadNameImageRouter