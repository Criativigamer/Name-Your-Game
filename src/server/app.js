import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import contaRouter from './routes/conta.routes.js'
import runRouter from './routes/run.routes.js'
import enemyRouter from './routes/enemy.routes.js'
import personagemRouter from './routes/personagem.routes.js'
import skillRouter from './routes/skill.routes.js'
import { UPLOAD_DIR } from './utils/imagem.js'
import { autenticar } from './middleware/auth.js'

const app = express()

app.disable('x-powered-by')
app.use(express.json())
app.use(cors({
    origin: 'http://localhost:3000', // a origem exata do front
    credentials: true,               // o front usa credentials: "include"
}))



// imagens enviadas pelos jogadores (nomes aleatórios; sem listagem de diretório)
app.use('/uploads', express.static(UPLOAD_DIR, {
    dotfiles: 'deny',
    index: false,
    setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff')
}))

app.use('/conta', contaRouter)
app.use('/run', autenticar)   // antes do router
app.use('/run', runRouter)
app.use('/enemy', enemyRouter)
app.use('/personagem', personagemRouter)
app.use('/skill', skillRouter)

app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada' }))

export default app

if (process.env.NODE_ENV !== 'test') {
    const PORT = process.env.PORT ?? 3333
    app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`))
}