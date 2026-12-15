import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { insertConta, findContaByEmail } from '../repository/conta.repository.js'
import { httpError } from '../utils/http.js'
import { gerarToken } from '../utils/token.js'

function hashSenha(senha) {
    const salt = randomBytes(16).toString('hex')
    const hash = scryptSync(senha, salt, 64).toString('hex')
    return `${salt}:${hash}`
}

function verificarSenha(senha, armazenada) {
    const [salt, hash] = armazenada.split(':')
    const teste = scryptSync(senha, salt, 64)
    return timingSafeEqual(teste, Buffer.from(hash, 'hex'))
}

export async function registerUser({ userName, email, senha } = {}) {
    if (!userName || !email || !senha) throw httpError(400, 'userName, email e senha são obrigatórios')
    if (senha.length < 6) throw httpError(400, 'A senha precisa ter ao menos 6 caracteres')

    const existente = await findContaByEmail(email)
    if (existente) throw httpError(409, 'E-mail já cadastrado')

    const nova = await insertConta({ userName, email, senha: hashSenha(senha) })
    return { id: nova.id, userName: nova.userName, email: nova.email }
}

export async function authenticate({ email, senha } = {}) {
    if (!email || !senha) throw httpError(400, 'email e senha são obrigatórios')

    const conta = await findContaByEmail(email)
    if (!conta || !verificarSenha(senha, conta.senha)) throw httpError(401, 'Credenciais inválidas')

    return {
        conta: { id: conta.id, userName: conta.userName, email: conta.email },
        token: gerarToken(conta.id),
    }
}
