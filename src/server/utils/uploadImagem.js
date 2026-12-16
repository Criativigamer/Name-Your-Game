import multer from 'multer'
import { MAX_BYTES } from './imagem.js'
import { httpError, sendError } from './http.js'

// Cria middleware Multer em memória para campos específicos; o arquivo só vai ao disco
// DEPOIS que o service valida autorização e conteúdo. Requisições JSON passam direto.
function criarUpload(campos) {
    const parser = multer({
        storage: multer.memoryStorage(),
        limits: {
            fileSize: MAX_BYTES,
            files: campos.length,
            fields: 10,
            fieldSize: 2048,
        },
    }).fields(campos)

    return function uploadMiddleware(req, res, next) {
        parser(req, res, (err) => {
            if (!err) return next()
            if (err instanceof multer.MulterError) {
                return sendError(
                    res,
                    err.code === 'LIMIT_FILE_SIZE'
                        ? httpError(413, `Imagem excede ${MAX_BYTES / 1024 / 1024} MB`)
                        : httpError(400, 'Upload inválido')
                )
            }
            return sendError(res, err)
        })
    }
}

export const uploadPersonagem = criarUpload([
    { name: 'img_idle', maxCount: 1 },
    { name: 'img_act', maxCount: 1 },
    { name: 'img_down', maxCount: 1 },
])

export const uploadInimigo = criarUpload([
    { name: 'img_idle', maxCount: 1 },
    { name: 'img_act', maxCount: 1 },
])

export const uploadSkill = criarUpload([
    { name: 'img', maxCount: 1 },
    { name: 'imagem', maxCount: 1 },
])
