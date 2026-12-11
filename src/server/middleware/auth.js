import jwt from 'jsonwebtoken'

/** Exige login: valida o token Bearer e disponibiliza req.contaId para o controller. */
export function autenticar(req, res, next) {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ')
    if (tipo !== 'Bearer' || !token) {
        return res.status(401).json({ erro: 'Faça login para continuar.' })
    }
    try {
        const { contaId } = jwt.verify(token, process.env.JWT_SECRET)
        req.contaId = contaId
        next()
    } catch {
        res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' })
    }
}