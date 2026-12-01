import express from 'express'
import { createEnemy, listEnemies, enemyAct } from '../controller/enemy.controller.js'

const enemyRouter = express.Router()

enemyRouter.post('/', createEnemy)
enemyRouter.get('/run/:runId', listEnemies)
enemyRouter.post('/:id/act', enemyAct)

export default enemyRouter
