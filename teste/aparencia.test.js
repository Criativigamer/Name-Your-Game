import { jest } from '@jest/globals'

const img = { salvarImagem: jest.fn(), removerImagem: jest.fn() }
jest.unstable_mockModule('../src/server/utils/imagem.js', () => ({ ...img }))

const ap = await import('../src/server/utils/aparencia.js')

const CONTA = 'conta-1'
const arquivo = { buffer: Buffer.from('png') }

describe('lerNome', () => {
    test.each([[null], [''], ['   '], ['\t \n']])('vazio explícito %p => null (restaura padrão)', (nome) => {
        expect(ap.lerNome({ nome }, 'Nome Antigo')).toBeNull()
    })

    test('ausente no body => preserva nome atual', () => {
        expect(ap.lerNome(undefined, 'Nome Antigo')).toBe('Nome Antigo')
        expect(ap.lerNome({}, 'Nome Antigo')).toBe('Nome Antigo')
        expect(ap.lerNome({})).toBeNull()
    })

    test('remove espaços nas pontas e preserva acentos/emoji', () => {
        expect(ap.lerNome({ nome: '  Zé 🐉  ' })).toBe('Zé 🐉')
    })

    test('limite exato (40) é aceito; acima dele => 400', () => {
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
})

describe('aplicarAparencia (multi-sprite preservando imagens existentes)', () => {
    const gravar = jest.fn()

    beforeEach(() => {
        img.salvarImagem.mockResolvedValue('/uploads/c/nova.png')
        gravar.mockImplementation(async (d) => ({ id: 'x', ...d }))
    })

    test('editar APENAS o nome PRESERVA as imagens já salvas (não apaga do disco)', async () => {
        await ap.aplicarAparencia({
            contaId: CONTA,
            atual: { nome: 'Antigo', img_idle: '/uploads/c/velha.png', img_act: '/uploads/c/act.png', img_down: null },
            body: { nome: 'Novo' },
            files: {},
            camposImagem: ['img_idle', 'img_act', 'img_down'],
            gravar,
        })
        expect(gravar).toHaveBeenCalledWith({
            nome: 'Novo',
            img_idle: '/uploads/c/velha.png',
            img_act: '/uploads/c/act.png',
            img_down: null,
            personalizado: true,
        })
        expect(img.salvarImagem).not.toHaveBeenCalled()
        expect(img.removerImagem).not.toHaveBeenCalled()
    })

    test('substitui apenas o sprite enviado e apaga o antigo SOMENTE após gravar', async () => {
        await ap.aplicarAparencia({
            contaId: CONTA,
            atual: { nome: 'Zé', img_idle: '/uploads/c/velha.png', img_act: '/uploads/c/act.png', img_down: null },
            body: {},
            files: { img_idle: [arquivo] },
            camposImagem: ['img_idle', 'img_act', 'img_down'],
            gravar,
        })
        expect(gravar).toHaveBeenCalledWith({
            nome: 'Zé',
            img_idle: '/uploads/c/nova.png',
            img_act: '/uploads/c/act.png',
            img_down: null,
            personalizado: true,
        })
        expect(img.removerImagem).toHaveBeenCalledTimes(1)
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/velha.png')
        expect(gravar.mock.invocationCallOrder[0]).toBeLessThan(img.removerImagem.mock.invocationCallOrder[0])
    })

    test('RISCO: nome inválido => 400 ANTES de gravar qualquer arquivo em disco', async () => {
        await expect(ap.aplicarAparencia({
            contaId: CONTA,
            atual: {},
            body: { nome: 'a'.repeat(999) },
            files: { img: [arquivo] },
            camposImagem: ['img'],
            gravar,
        })).rejects.toMatchObject({ status: 400 })
        expect(img.salvarImagem).not.toHaveBeenCalled()
        expect(gravar).not.toHaveBeenCalled()
    })

    test('RISCO: se o banco falhar, remove o arquivo NOVO (sem órfão) e mantém o antigo', async () => {
        gravar.mockRejectedValue(new Error('db caiu'))
        await expect(ap.aplicarAparencia({
            contaId: CONTA,
            atual: { img: '/uploads/c/velha.png' },
            body: {},
            files: { img: [arquivo] },
            camposImagem: ['img'],
            gravar,
        })).rejects.toThrow('db caiu')
        expect(img.removerImagem).toHaveBeenCalledTimes(1)
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/nova.png')
    })
})

describe('views (multi-sprite + fallback para catálogo e idle)', () => {
    test('personagem sem personalização mostra nome e imagem do catálogo com act/down caindo para idle', () => {
        const v = ap.viewPersonagem({
            id: 'p1', codigo: 'mago', nome: null, img_idle: null, img_act: null, img_down: null,
            personalizado: false, ordem: 1, hp: 80, hpMax: 80, mp: 100, mpMax: 100,
        })
        expect(v).toMatchObject({
            nome: 'Mago',
            img_idle: '/assets/default/personagens/mago.png',
            img_act: '/assets/default/personagens/mago.png',
            img_down: '/assets/default/personagens/mago.png',
            estado: 'idle',
            personalizado: false,
        })
    })

    test('valores personalizados têm prioridade; hp 0 => estado down', () => {
        const v = ap.viewPersonagem({
            id: 'p1', codigo: 'mago', nome: 'Zé', img_idle: '/uploads/c/idle.png', img_act: null, img_down: '/uploads/c/down.png',
            personalizado: true, hp: 0, hpMax: 80, mp: 10, mpMax: 100,
        })
        expect(v).toMatchObject({
            nome: 'Zé',
            img_idle: '/uploads/c/idle.png',
            img_act: '/uploads/c/idle.png',
            img_down: '/uploads/c/down.png',
            estado: 'down',
        })
    })

    test('inimigo expõe tipo=codigo e fallback de img_act para img_idle', () => {
        const v = ap.viewInimigo({
            id: 'i1', codigo: 'slime', nome: 'Geleia', img_idle: null, img_act: null,
            personalizado: true, hp: 50, hpMax: 50, ordem: 0,
        })
        expect(v).toMatchObject({
            nome: 'Geleia',
            tipo: 'slime',
            img_idle: '/assets/default/inimigos/slime.png',
            img_act: '/assets/default/inimigos/slime.png',
            hp: 50,
            hpMax: 50,
        })
    })

    test('RISCO: codigo removido do catálogo cai no fallback /assets/default/unknown.png', () => {
        expect(ap.viewSkill({ codigo: 'sumiu', nome: null, img: null })).toMatchObject({
            nome: 'Desconhecido', img: '/assets/default/unknown.png',
        })
    })
})
