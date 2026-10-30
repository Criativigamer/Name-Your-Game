import express from 'express'
import {createUser} from '../controller/conta.controller.js'
const contaRouter = express.Router

contaRouter.post('/', createUser)



export default contaRouter