export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(valor) {
    return typeof valor === 'string' && UUID.test(valor)
}

// Cria um Error com status HTTP, lançado pelos services
export function httpError(status, message) {
    return Object.assign(new Error(message), { status })
}

// Converte qualquer erro em resposta JSON (usado nos controllers)
export function sendError(res, err) {
    const status = err.status ?? 500
    if (status === 500) console.error(err)
    return res.status(status).json({ erro: status === 500 ? 'Erro interno' : err.message })
}

// Retorna só as chaves permitidas que foram enviadas (!== undefined)
export function pick(obj = {}, keys) {
    return Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]))
}

// ID da conta autenticado pelo middleware JWT (src/server/middleware/auth.js)
export function getContaId(req) {
    return req.contaId ?? null
}
