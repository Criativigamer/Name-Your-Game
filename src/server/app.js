import express from 'express'
import imageRouter from './routes/uploadNameImage.routes'

const server = express()

server.use(imageRouter)

server.listen(3000)  