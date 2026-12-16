import express from 'express'
import {
    queryEnemies,
    listEnemies,
    createEnemy,
    updateAparencia,
} from '../controller/enemy.controller.js'
import { uploadInimigo } from '../utils/uploadImagem.js'

const enemyRouter = express.Router()

enemyRouter.get('/', queryEnemies)
enemyRouter.get('/run/:runId', listEnemies)
enemyRouter.post('/', uploadInimigo, createEnemy)
enemyRouter.patch('/:id', uploadInimigo, updateAparencia)

export default enemyRouter
