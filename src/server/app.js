import 'dotenv/config'
import express from 'express'
import contaRouter from './routes/conta.routes.js'
import runRouter from './routes/run.routes.js'
import enemyRouter from './routes/enemy.routes.js'
import uploadNameImageRouter from './routes/uploadNameImage.routes.js'
import personagemRouter from './routes/personagem.routes.js'
import skillRouter from './routes/skill.routes.js'



const app = express()

app.use(express.json())

app.use('/conta', contaRouter)
app.use('/run', runRouter)
app.use('/enemy', enemyRouter)
app.use('/upload', uploadNameImageRouter)
app.use('/personagem', personagemRouter)
app.use('/skill', skillRouter)

app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada' }))

const PORT = process.env.PORT ?? 3000
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`))