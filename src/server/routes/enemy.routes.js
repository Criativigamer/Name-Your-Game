import express from 'express'
import { createEnemy, listEnemies, updateAparencia, enemyAct } from '../controller/enemy.controller.js'
import { uploadImagem } from '../utils/uploadImagem.js'

const enemyRouter = express.Router()

enemyRouter.post('/', createEnemy)
enemyRouter.get('/run/:runId', listEnemies)
enemyRouter.put('/:id/aparencia', uploadImagem, updateAparencia)
enemyRouter.post('/:id/act', enemyAct)

export default enemyRouter