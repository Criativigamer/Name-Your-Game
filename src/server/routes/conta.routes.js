import express from 'express'
import { createUser, signIn } from '../controller/conta.controller.js'

const contaRouter = express.Router()

contaRouter.post('/cadastro', createUser)

contaRouter.post('/login', signIn)

export default contaRouter
