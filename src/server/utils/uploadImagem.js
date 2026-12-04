import multer from 'multer'
import { MAX_BYTES } from './imagem.js'
import { httpError, sendError } from './http.js'

// Campo "imagem" em multipart/form-data. Fica em memória: o arquivo só vai pro disco
// DEPOIS que o service validou o dono e o conteúdo. Requisições JSON passam direto.
const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_BYTES, files: 1, fields: 5, fieldSize: 1024 }
}).single('imagem')

export function uploadImagem(req, res, next) {
    parser(req, res, (err) => {
        if (!err) return next()
        if (err instanceof multer.MulterError) {
            return sendError(res, err.code === 'LIMIT_FILE_SIZE'
                ? httpError(413, 'Imagem excede 2 MB')
                : httpError(400, 'Upload inválido'))
        }
        return sendError(res, err)
    })
}
