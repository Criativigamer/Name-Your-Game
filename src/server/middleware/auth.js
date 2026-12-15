import { verificarToken } from '../utils/token.js'

/**
 * Exige login. Lê "Authorization: Bearer <token>", valida e preenche req.contaId,
 * que os controllers repassam aos services (é o que isola os dados entre contas, RF005).
 * Responde 401: o front trata qualquer 401 como sessão expirada e leva ao /login.
 */
export function autenticar(req, res, next) {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ')
    console.log(tipo)
    console.log(token)
    if (tipo !== 'Bearer' || !token) {
        return res.status(401).json({ erro: 'Faça login para continuar.' })
    }
    try {
        req.contaId = verificarToken(token)
        next()
    } catch {
        res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' })
    }
}
