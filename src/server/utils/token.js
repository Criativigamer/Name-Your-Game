import jwt from 'jsonwebtoken'

const VALIDADE = '7d'

/** Lê o segredo a cada uso e falha alto se não estiver no .env (melhor que assinar com undefined). */
function segredo() {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET não definido no .env')
    return process.env.JWT_SECRET
}

/** Gera o token Bearer que o front guarda e envia no header Authorization. */
export function gerarToken(contaId) {
    return jwt.sign({ contaId }, segredo(), { expiresIn: VALIDADE })
}

/** Valida o token e devolve o contaId. Lança erro se for inválido ou estiver expirado. */
export function verificarToken(token) {
    return jwt.verify(token, segredo()).contaId
}
