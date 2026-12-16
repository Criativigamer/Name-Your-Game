import { insertConta, findContaByEmail } from '../repository/conta.repository.js'
import { httpError } from '../utils/http.js'
import { gerarToken } from '../utils/token.js'
import { hashSenha, verificarSenha } from '../utils/senha.js'
import { normalizarEmail, validarCadastro, serializarConta } from '../utils/conta.js'

export async function registerUser({ nome, userName, email, senha } = {}) {
    const nomeFinal = String(nome ?? userName ?? '').trim()
    const emailNormalizado = normalizarEmail(email)

    const erroValidacao = validarCadastro({ nome: nomeFinal, email: emailNormalizado, senha })
    if (erroValidacao) throw httpError(400, erroValidacao)

    const existente = await findContaByEmail(emailNormalizado)
    if (existente) throw httpError(409, 'E-mail já cadastrado.')

    const nova = await insertConta({
        userName: nomeFinal,
        email: emailNormalizado,
        senha: await hashSenha(senha),
    })

    return {
        conta: serializarConta(nova),
        token: gerarToken(nova.id),
    }
}

export async function authenticate({ email, senha } = {}) {
    const emailNormalizado = normalizarEmail(email)
    if (!emailNormalizado || !senha) throw httpError(400, 'E-mail e senha são obrigatórios.')

    const conta = await findContaByEmail(emailNormalizado)
    if (!conta || !(await verificarSenha(senha, conta.senha))) {
        throw httpError(401, 'Credenciais inválidas.')
    }

    return {
        conta: serializarConta(conta),
        token: gerarToken(conta.id),
    }
}
