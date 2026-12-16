import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import contaRouter from './routes/conta.routes.js'
import runRouter from './routes/run.routes.js'
import enemyRouter from './routes/enemy.routes.js'
import personagemRouter from './routes/personagem.routes.js'
import skillRouter from './routes/skill.routes.js'
import { UPLOAD_DIR } from './utils/imagem.js'
import { autenticar } from './middleware/auth.js'

const ASSETS_DIR = path.resolve(fileURLToPath(new URL('../../assets', import.meta.url)))
const origensPermitidas = (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)

const app = express()

app.disable('x-powered-by')
app.use(express.json())
app.use(cors({
    origin: origensPermitidas.length === 1 ? origensPermitidas[0] : origensPermitidas,
    credentials: true,
}))

const opcoesEstatico = {
    dotfiles: 'deny',
    index: false,
    setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff')
}

// imagens enviadas pelos jogadores e assets padrão do catálogo (sem listagem de diretório)
app.use('/uploads', express.static(UPLOAD_DIR, opcoesEstatico))
app.use('/assets', express.static(ASSETS_DIR, opcoesEstatico))

// Rotas públicas
app.use('/conta', contaRouter)

// Rotas autenticadas (JWT Bearer obrigatório — RF005)
app.use('/run', autenticar, runRouter)
app.use('/personagens', autenticar, personagemRouter)
app.use('/skills', autenticar, skillRouter)
app.use('/enemies', autenticar, enemyRouter)

app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada' }))

export default app

if (process.env.NODE_ENV !== 'test') {
    const PORT = process.env.PORT ?? 3333
    app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`))
}
