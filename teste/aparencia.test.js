import { jest } from '@jest/globals'

const img = { salvarImagem: jest.fn(), removerImagem: jest.fn() }
jest.unstable_mockModule('../../utils/imagem.js', () => ({ ...img }))

const ap = await import('../../utils/aparencia.js')

const CONTA = 'conta-1'
const arquivo = { buffer: Buffer.from('png') }

describe('lerNome (campo do pop-up)', () => {
    test.each([[undefined], [null], [''], ['   '], ['\t \n']])('RISCO: vazio %p => null (usa o padrão)', (nome) => {
        expect(ap.lerNome({ nome })).toBeNull()
    })

    test('sem body => null', () => {
        expect(ap.lerNome(undefined)).toBeNull()
        expect(ap.lerNome({})).toBeNull()
    })

    test('remove espaços nas pontas e preserva acentos/emoji', () => {
        expect(ap.lerNome({ nome: '  Zé 🐉  ' })).toBe('Zé 🐉')
    })

    test('limite exato é aceito; acima dele => 400', () => {
        expect(ap.lerNome({ nome: 'a'.repeat(ap.MAX_NOME) })).toHaveLength(ap.MAX_NOME)
        expect(() => ap.lerNome({ nome: 'a'.repeat(ap.MAX_NOME + 1) })).toThrow(expect.objectContaining({ status: 400 }))
    })

    test.each([[123], [{}], [['a']], [true]])('RISCO: tipo %p não é texto => 400', (nome) => {
        expect(() => ap.lerNome({ nome })).toThrow(expect.objectContaining({ status: 400 }))
    })

    test('RISCO: caracteres de controle => 400', () => {
        expect(() => ap.lerNome({ nome: 'a\u0000b' })).toThrow(expect.objectContaining({ status: 400 }))
        expect(() => ap.lerNome({ nome: 'a\u001bb' })).toThrow(expect.objectContaining({ status: 400 }))
    })

    test('não escapa HTML (responsabilidade do front: usar textContent)', () => {
        expect(ap.lerNome({ nome: '<b>x</b>' })).toBe('<b>x</b>')
    })
})

describe('aplicarAparencia (fluxo único do pop-up)', () => {
    const gravar = jest.fn()
    beforeEach(() => {
        img.salvarImagem.mockResolvedValue('/uploads/c/nova.png')
        gravar.mockImplementation(async (d) => ({ id: 'x', ...d }))
    })

    test('"Pular" (nada preenchido): grava nulls e personalizado=true', async () => {
        await ap.aplicarAparencia({ contaId: CONTA, atual: { img: null }, body: {}, file: undefined, gravar })
        expect(gravar).toHaveBeenCalledWith({ nome: null, img: null, personalizado: true })
        expect(img.salvarImagem).not.toHaveBeenCalled()
    })

    test('só nome: imagem fica no padrão (null)', async () => {
        await ap.aplicarAparencia({ contaId: CONTA, atual: {}, body: { nome: 'Zé' }, gravar })
        expect(gravar).toHaveBeenCalledWith({ nome: 'Zé', img: null, personalizado: true })
    })

    test('só imagem: nome fica no padrão (null)', async () => {
        await ap.aplicarAparencia({ contaId: CONTA, atual: {}, body: {}, file: arquivo, gravar })
        expect(img.salvarImagem).toHaveBeenCalledWith(CONTA, arquivo.buffer)
        expect(gravar).toHaveBeenCalledWith({ nome: null, img: '/uploads/c/nova.png', personalizado: true })
    })

    test('apaga a imagem ANTIGA somente depois de gravar', async () => {
        await ap.aplicarAparencia({ contaId: CONTA, atual: { img: '/uploads/c/velha.png' }, body: {}, file: arquivo, gravar })
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/velha.png')
        expect(gravar.mock.invocationCallOrder[0]).toBeLessThan(img.removerImagem.mock.invocationCallOrder[0])
    })

    test('RISCO: nome inválido => 400 ANTES de gravar qualquer arquivo em disco', async () => {
        await expect(ap.aplicarAparencia({
            contaId: CONTA, atual: {}, body: { nome: 'a'.repeat(999) }, file: arquivo, gravar
        })).rejects.toMatchObject({ status: 400 })
        expect(img.salvarImagem).not.toHaveBeenCalled()
        expect(gravar).not.toHaveBeenCalled()
    })

    test('imagem inválida => 400, nada é gravado e a imagem antiga permanece', async () => {
        img.salvarImagem.mockRejectedValue(Object.assign(new Error('formato'), { status: 400 }))
        await expect(ap.aplicarAparencia({
            contaId: CONTA, atual: { img: '/uploads/c/velha.png' }, body: {}, file: arquivo, gravar
        })).rejects.toMatchObject({ status: 400 })
        expect(gravar).not.toHaveBeenCalled()
        expect(img.removerImagem).not.toHaveBeenCalled()
    })

    test('RISCO: se o banco falhar, apaga o arquivo NOVO (sem órfão) e mantém o antigo', async () => {
        gravar.mockRejectedValue(new Error('db caiu'))
        await expect(ap.aplicarAparencia({
            contaId: CONTA, atual: { img: '/uploads/c/velha.png' }, body: {}, file: arquivo, gravar
        })).rejects.toThrow('db caiu')
        expect(img.removerImagem).toHaveBeenCalledTimes(1)
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/nova.png')
    })
})

describe('views (padrão aplicado na leitura)', () => {
    test('personagem sem personalização mostra nome e imagem do catálogo', () => {
        const v = ap.viewPersonagem({ codigo: 'mago', nome: null, img: null, personalizado: false, hp: 10, mp: 1 })
        expect(v).toMatchObject({ nome: 'Mago', img: '/assets/default/personagens/mago.png', estado: 'idle', personalizado: false })
    })

    test('valores personalizados têm prioridade; hp 0 => down', () => {
        const v = ap.viewPersonagem({ codigo: 'mago', nome: 'Zé', img: '/uploads/c/a.png', personalizado: true, hp: 0, mp: 1 })
        expect(v).toMatchObject({ nome: 'Zé', img: '/uploads/c/a.png', estado: 'down' })
    })

    test('só um dos campos personalizado: o outro cai no padrão', () => {
        const v = ap.viewInimigo({ codigo: 'slime', nome: 'Geleia', img: null, personalizado: true })
        expect(v).toMatchObject({ nome: 'Geleia', img: '/assets/default/inimigos/slime.png' })
    })

    test('RISCO: codigo removido do catálogo não quebra a leitura (fallback)', () => {
        expect(ap.viewSkill({ codigo: 'sumiu', nome: null, img: null })).toMatchObject({
            nome: 'Desconhecido', img: '/assets/default/unknown.png'
        })
    })

    test('skill mantém dmg/cost vindos da linha', () => {
        expect(ap.viewSkill({ codigo: 'gosma', nome: null, img: null, dmg: 6, cost: 0 })).toMatchObject({ nome: 'Gosma', dmg: 6, cost: 0 })
    })
})
