import { jest } from '@jest/globals'
import { httpError, sendError, pick, getContaId, isUuid } from '../src/server/utils/http.js'

function mockRes() {
    const res = {}
    res.status = jest.fn().mockReturnValue(res)
    res.json = jest.fn().mockReturnValue(res)
    return res
}

describe('httpError', () => {
    test('cria Error com status e mensagem', () => {
        const err = httpError(404, 'não achei')
        expect(err).toBeInstanceOf(Error)
        expect(err.status).toBe(404)
        expect(err.message).toBe('não achei')
    })
})

describe('sendError', () => {
    test('erros com status expõem a mensagem', () => {
        const res = mockRes()
        sendError(res, httpError(403, 'proibido'))
        expect(res.status).toHaveBeenCalledWith(403)
        expect(res.json).toHaveBeenCalledWith({ erro: 'proibido' })
    })

    test('RISCO: erro inesperado vira 500 e NÃO vaza a mensagem interna', () => {
        jest.spyOn(console, 'error').mockImplementation(() => {})
        const res = mockRes()
        sendError(res, new Error('connection string postgres://user:pass@host'))
        expect(res.status).toHaveBeenCalledWith(500)
        expect(res.json).toHaveBeenCalledWith({ erro: 'Erro interno' })
    })
})

describe('pick (proteção contra mass assignment)', () => {
    test('retorna só as chaves permitidas', () => {
        expect(pick({ nome: 'a', hp: 999, run_id: 'x' }, ['nome'])).toEqual({ nome: 'a' })
    })

    test('ignora undefined mas mantém 0, false e null', () => {
        expect(pick({ a: 0, b: false, c: null, d: undefined }, ['a', 'b', 'c', 'd']))
            .toEqual({ a: 0, b: false, c: null })
    })

    test('aceita obj undefined', () => {
        expect(pick(undefined, ['a'])).toEqual({})
    })
})

describe('getContaId e isUuid', () => {
    test('lê exclusivamente req.contaId preenchido pelo middleware JWT', () => {
        expect(getContaId({ contaId: 'c1', body: { contaId: 'hack' }, query: { contaId: 'hack' } })).toBe('c1')
        expect(getContaId({ body: { contaId: 'hack' }, query: { contaId: 'hack' } })).toBeNull()
    })

    test('valida UUIDs corretamente', () => {
        expect(isUuid('11111111-1111-4111-8111-111111111111')).toBe(true)
        expect(isUuid('invalido')).toBe(false)
        expect(isUuid(undefined)).toBe(false)
    })
})
