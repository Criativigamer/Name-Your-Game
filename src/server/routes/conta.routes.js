import express from 'express'
import { createUser, signIn } from '../controller/conta.controller.js'

const contaRouter = express.Router()

contaRouter.post('/createAcc', createUser)

contaRouter.post('/', signIn)

export default contaRouter
