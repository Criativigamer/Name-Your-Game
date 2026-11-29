import express from 'express'
import {wave} from '../controller/run.controller.js'
const runRouter = express.Router

runRouter.det('/id:/run', wave)



export default runRouter