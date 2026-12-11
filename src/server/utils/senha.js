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
 * Compara em tempo constante (timingSafeEqual) e devolve false, sem lançar erro,
 * se o hash guardado estiver malformado.
 */
export async function verificarSenha(senha, hashSalvo) {
    const [algoritmo, saltHex, chaveHex] = String(hashSalvo ?? '').split('$')
    if (algoritmo !== 'scrypt' || !saltHex || !chaveHex) return false
    const esperada = Buffer.from(chaveHex, 'hex')
    const calculada = await scryptAsync(senha, Buffer.from(saltHex, 'hex'), esperada.length)
    return timingSafeEqual(calculada, esperada)
}
