import { jest } from '@jest/globals'

const repo = { listPersonagensByRun: jest.fn(), findPersonagemComConta: jest.fn(), updatePersonagemById: jest.fn() }
const runRepo = { findRunById: jest.fn() }
const img = { salvarImagem: jest.fn(), removerImagem: jest.fn(), copiarImagem: jest.fn() }
jest.unstable_mockModule('../../repository/personagem.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../../repository/run.repository.js', () => ({ ...runRepo }))
jest.unstable_mockModule('../../utils/imagem.js', () => ({ ...img }))

const svc = await import('../../services/personagem.services.js')

const CONTA = 'conta-1'
const arquivo = { buffer: Buffer.from('png') }
const base = (over = {}) => ({
    id: 'p1', run_id: 'run-1', codigo: 'guerreiro', nome: null, img: null, personalizado: false, hp: 50, mp: 20, ...over
})
const dono = (p = base(), conta_id = CONTA) => repo.findPersonagemComConta.mockResolvedValue({ personagem: p, conta_id })

beforeEach(() => {
    repo.updatePersonagemById.mockImplementation(async (id, d) => ({ ...base(), ...d }))
    img.salvarImagem.mockResolvedValue('/uploads/c/nova.png')
})

describe('API do módulo', () => {
    test('RISCO: o cliente não tem como editar stats nem criar/alterar dados fixos', () => {
        expect(Object.keys(svc).sort()).toEqual(['getPersonagem', 'listByRun', 'updateAparencia'])
    })
})

describe('autorização', () => {
    test('401 sem contaId', async () => {
        await expect(svc.getPersonagem('p1', undefined)).rejects.toMatchObject({ status: 401 })
    })

    test('404 para personagem inexistente', async () => {
        repo.findPersonagemComConta.mockResolvedValue(null)
        await expect(svc.getPersonagem('x', CONTA)).rejects.toMatchObject({ status: 404 })
    })

    test.each([
        ['getPersonagem', ['p1', CONTA]],
        ['updateAparencia', ['p1', CONTA, { nome: 'x' }, arquivo]]
    ])('RISCO: %s => 403 para personagem de outra conta; nada é gravado nem salvo em disco', async (fn, args) => {
        dono(base(), 'outra-conta')
        await expect(svc[fn](...args)).rejects.toMatchObject({ status: 403 })
        expect(repo.updatePersonagemById).not.toHaveBeenCalled()
        expect(img.salvarImagem).not.toHaveBeenCalled()
        expect(img.removerImagem).not.toHaveBeenCalled()
    })

    test('listByRun: 401/404/403 e só lista se a run é da conta', async () => {
        await expect(svc.listByRun('run-1', undefined)).rejects.toMatchObject({ status: 401 })
        runRepo.findRunById.mockResolvedValue(null)
        await expect(svc.listByRun('run-1', CONTA)).rejects.toMatchObject({ status: 404 })
        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.listByRun('run-1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(repo.listPersonagensByRun).not.toHaveBeenCalled()
    })
})

describe('leitura (primeiro encontro)', () => {
    test('personagem novo: padrão do catálogo e personalizado=false (front abre o pop-up)', async () => {
        dono()
        expect(await svc.getPersonagem('p1', CONTA)).toMatchObject({
            nome: 'Guerreiro', img: '/assets/default/personagens/guerreiro.png', personalizado: false, estado: 'idle'
        })
    })

    test('hp 0 => estado down', async () => {
        dono(base({ hp: 0 }))
        expect((await svc.getPersonagem('p1', CONTA)).estado).toBe('down')
    })

    test('listByRun aplica o padrão em todos', async () => {
        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: CONTA })
        repo.listPersonagensByRun.mockResolvedValue([base(), base({ id: 'p2', codigo: 'mago', nome: 'Zé', personalizado: true })])
        const r = await svc.listByRun('run-1', CONTA)
        expect(r.map((p) => p.nome)).toEqual(['Guerreiro', 'Zé'])
    })
})

describe('updateAparencia (pop-up)', () => {
    test('"Pular" com tudo vazio: grava padrão e marca personalizado', async () => {
        dono()
        const r = await svc.updateAparencia('p1', CONTA, { nome: '   ' }, undefined)
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: null, img: null, personalizado: true })
        expect(r).toMatchObject({ nome: 'Guerreiro', personalizado: true })
    })

    test('nome + imagem: salva arquivo, grava e apaga a imagem antiga', async () => {
        dono(base({ img: '/uploads/c/velha.png', personalizado: true }))
        const r = await svc.updateAparencia('p1', CONTA, { nome: 'Zé' }, arquivo)
        expect(img.salvarImagem).toHaveBeenCalledWith(CONTA, arquivo.buffer)
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: 'Zé', img: '/uploads/c/nova.png', personalizado: true })
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/velha.png')
        expect(r).toMatchObject({ nome: 'Zé', img: '/uploads/c/nova.png' })
    })

    test('RISCO (mass assignment): hp, mp, codigo, id e run_id enviados no body são IGNORADOS', async () => {
        dono()
        await svc.updateAparencia('p1', CONTA, { nome: 'Zé', hp: 9999, mp: 9999, codigo: 'mago', id: 'hack', run_id: 'outra' })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: 'Zé', img: null, personalizado: true })
    })

    test('RISCO: nome inválido => 400 sem tocar no disco nem no banco', async () => {
        dono()
        await expect(svc.updateAparencia('p1', CONTA, { nome: 'a'.repeat(500) }, arquivo)).rejects.toMatchObject({ status: 400 })
        expect(img.salvarImagem).not.toHaveBeenCalled()
        expect(repo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('imagem inválida => erro propagado e personagem intacto', async () => {
        dono()
        img.salvarImagem.mockRejectedValue(Object.assign(new Error('formato'), { status: 400 }))
        await expect(svc.updateAparencia('p1', CONTA, {}, arquivo)).rejects.toMatchObject({ status: 400 })
        expect(repo.updatePersonagemById).not.toHaveBeenCalled()
    })
})