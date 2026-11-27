import express from 'express'
import {} from '../controller/run.controller.js'
const runRouter = express.Router

runRouter.post('/run', createUser)



export default runRouter