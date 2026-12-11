import { randomUUID } from 'node:crypto'
import { mkdir, writeFile, unlink, copyFile } from 'node:fs/promises'
import path from 'node:path'
import { httpError } from './http.js'

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? 'uploads')
export const URL_PREFIX = '/uploads'
export const MAX_BYTES = 2 * 1024 * 1024

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

// Detecta o formato pelos "magic bytes" (não confia em mimetype nem extensão enviados).
// SVG fica de fora de propósito (pode carregar script).
export function detectarTipo(buf) {
    if (!Buffer.isBuffer(buf)) return null
    if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG)) return 'png'
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg'
    if (buf.length >= 6 && ['GIF87a', 'GIF89a'].includes(buf.subarray(0, 6).toString('latin1'))) return 'gif'
    if (buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF'
        && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp'
    return null
}

// Caminho em disco SOMENTE se a URL é um upload desta conta (nome gerado pelo servidor)
function caminhoLocal(contaId, url) {
    if (typeof contaId !== 'string' || !UUID.test(contaId) || typeof url !== 'string') return null
    const m = url.match(new RegExp(`^${URL_PREFIX}/${contaId}/([0-9a-f-]{36}\\.(?:png|jpg|gif|webp))$`, 'i'))
    return m ? path.join(UPLOAD_DIR, contaId, m[1]) : null
}

async function gravar(contaId, buffer, ext) {
    const nome = `${randomUUID()}.${ext}`
    await mkdir(path.join(UPLOAD_DIR, contaId), { recursive: true })
    await writeFile(path.join(UPLOAD_DIR, contaId, nome), buffer)
    return `${URL_PREFIX}/${contaId}/${nome}`
}

// Valida e grava a imagem; devolve a URL pública. O nome do arquivo é sempre gerado aqui.
export async function salvarImagem(contaId, buffer) {
    if (typeof contaId !== 'string' || !UUID.test(contaId)) throw httpError(400, 'Conta inválida')
    if (!buffer?.length) throw httpError(400, 'Arquivo de imagem vazio')
    if (buffer.length > MAX_BYTES) throw httpError(413, `Imagem excede ${MAX_BYTES / 1024 / 1024} MB`)
    const ext = detectarTipo(buffer)
    if (!ext) throw httpError(400, 'Formato inválido. Use PNG, JPEG, GIF ou WEBP')
    return gravar(contaId, buffer, ext)
}

// Apaga o arquivo, apenas se for upload desta conta. Nunca lança por arquivo ausente.
export async function removerImagem(contaId, url) {
    const caminho = caminhoLocal(contaId, url)
    if (!caminho) return
    try { await unlink(caminho) } catch (err) { if (err.code !== 'ENOENT') throw err }
}

// Duplica um upload da conta (cada linha é dona do próprio arquivo). Sem arquivo próprio => null.
export async function copiarImagem(contaId, url) {
    const origem = caminhoLocal(contaId, url)
    if (!origem) return null
    const ext = path.extname(origem).slice(1)
    const nome = `${randomUUID()}.${ext}`
    try {
        await copyFile(origem, path.join(UPLOAD_DIR, contaId, nome))
    } catch (err) {
        if (err.code === 'ENOENT') return null
        throw err
    }
    return `${URL_PREFIX}/${contaId}/${nome}`
}
