import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

// scrypt já vem no Node: não precisa instalar bcrypt/argon2.
const scryptAsync = promisify(scrypt)
const TAMANHO_CHAVE = 64

/**
 * Gera o hash de uma senha para guardar em conta.senha.
 * Formato: "scrypt$<salt em hex>$<hash em hex>" (~170 caracteres, cabe no varchar(255)).
 * O salt é aleatório, então a mesma senha gera hashes diferentes.
 */
export async function hashSenha(senha) {
    const salt = randomBytes(16)
    const chave = await scryptAsync(senha, salt, TAMANHO_CHAVE)
    return `scrypt$${salt.toString('hex')}$${chave.toString('hex')}`
}

/**
 * Confere uma senha digitada contra o hash salvo.
 * Aceita o formato atual ("scrypt$<salt>$<hash>") e, por compatibilidade,
 * o formato legado ("<saltHex>:<hashHex>").
 * Compara em tempo constante (timingSafeEqual) e devolve false, sem lançar erro,
 * se o hash guardado estiver malformado.
 */
export async function verificarSenha(senha, hashSalvo) {
    const texto = String(hashSalvo ?? '')
    let salt
    let chaveHex

    if (texto.startsWith('scrypt$')) {
        const [algoritmo, saltHex, hashHex] = texto.split('$')
        if (algoritmo !== 'scrypt' || !saltHex || !hashHex) return false
        salt = Buffer.from(saltHex, 'hex')
        chaveHex = hashHex
    } else if (texto.includes(':')) {
        const [saltStr, hashHex] = texto.split(':')
        if (!saltStr || !hashHex) return false
        salt = saltStr
        chaveHex = hashHex
    } else {
        return false
    }

    const esperada = Buffer.from(chaveHex, 'hex')
    if (esperada.length === 0) return false
    const calculada = await scryptAsync(senha, salt, esperada.length)
    return calculada.length === esperada.length && timingSafeEqual(calculada, esperada)
}
