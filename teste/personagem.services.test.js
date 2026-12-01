import { jest } from '@jest/globals'

const repo = { listPersonagensByRun: jest.fn(), findPersonagemComConta: jest.fn(), updatePersonagemById: jest.fn() }
const runRepo = { findRunById: jest.fn() }
jest.unstable_mockModule('../../repository/personagem.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../../repository/run.repository.js', () => ({ ...runRepo }))

const svc = await import('../../services/personagem.services.js')

const CONTA = 'conta-1'
const base = (over = {}) => ({
    id: 'p1', run_id: 'run-1', nome: 'Herói', hp: 50, mp: 20,
    img_idle: 'a.png', img_act: 'a.png', img_down: 'a.png', ...over
})
const dono = (p = base(), conta_id = CONTA) => repo.findPersonagemComConta.mockResolvedValue({ personagem: p, conta_id })
const eco = () => repo.updatePersonagemById.mockImplementation(async (id, d) => ({ ...base(), ...d }))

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
        ['updateProfile', ['p1', CONTA, { nome: 'x' }]],
        ['applyStats', ['p1', CONTA, { hp: -1 }]]
    ])('RISCO: %s retorna 403 para personagem de outra conta e não grava', async (fn, args) => {
        dono(base(), 'outra-conta')
        await expect(svc[fn](...args)).rejects.toMatchObject({ status: 403 })
        expect(repo.updatePersonagemById).not.toHaveBeenCalled()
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

describe('estado (idle/down)', () => {
    test('hp > 0 => idle usa img_idle', async () => {
        dono(base({ hp: 1, img_idle: 'idle.png', img_down: 'down.png' }))
        const r = await svc.getPersonagem('p1', CONTA)
        expect(r).toMatchObject({ estado: 'idle', img_atual: 'idle.png' })
    })

    test('hp = 0 => down usa img_down', async () => {
        dono(base({ hp: 0, img_idle: 'idle.png', img_down: 'down.png' }))
        const r = await svc.getPersonagem('p1', CONTA)
        expect(r).toMatchObject({ estado: 'down', img_atual: 'down.png' })
    })

    test('listByRun aplica o estado em todos', async () => {
        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: CONTA })
        repo.listPersonagensByRun.mockResolvedValue([base({ hp: 0 }), base({ id: 'p2', hp: 5 })])
        const r = await svc.listByRun('run-1', CONTA)
        expect(r.map((p) => p.estado)).toEqual(['down', 'idle'])
    })
})

describe('updateProfile (RF001/RF002)', () => {
    beforeEach(() => eco())

    test('400 sem nenhum campo válido', async () => {
        dono()
        await expect(svc.updateProfile('p1', CONTA, {})).rejects.toMatchObject({ status: 400 })
        await expect(svc.updateProfile('p1', CONTA, { hp: 999 })).rejects.toMatchObject({ status: 400 })
        expect(repo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('RISCO (mass assignment): hp, mp, id e run_id enviados no body são IGNORADOS', async () => {
        dono()
        await svc.updateProfile('p1', CONTA, { nome: 'Novo', hp: 9999, mp: 9999, id: 'hack', run_id: 'outra-run' })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: 'Novo' })
    })

    test('act/down acompanham a nova idle quando eram iguais à antiga', async () => {
        dono(base({ img_idle: 'a', img_act: 'a', img_down: 'a' }))
        await svc.updateProfile('p1', CONTA, { img_idle: 'b' })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { img_idle: 'b', img_act: 'b', img_down: 'b' })
    })

    test('imagem act personalizada NÃO é sobrescrita', async () => {
        dono(base({ img_idle: 'a', img_act: 'custom', img_down: 'a' }))
        await svc.updateProfile('p1', CONTA, { img_idle: 'b' })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { img_idle: 'b', img_down: 'b' })
    })

    test('act enviada explicitamente tem prioridade', async () => {
        dono(base({ img_idle: 'a', img_act: 'a', img_down: 'a' }))
        await svc.updateProfile('p1', CONTA, { img_idle: 'b', img_act: 'z' })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { img_idle: 'b', img_act: 'z', img_down: 'b' })
    })
})

describe('applyStats', () => {
    beforeEach(() => eco())

    test('RISCO: dano maior que o hp nunca deixa valor negativo', async () => {
        dono(base({ hp: 10 }))
        await svc.applyStats('p1', CONTA, { hp: -999 })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { hp: 0 })
    })

    test('mp também é limitado em 0', async () => {
        dono(base({ mp: 5 }))
        await svc.applyStats('p1', CONTA, { mp: -6 })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { mp: 0 })
    })

    test('cura soma ao valor atual e só atualiza o campo enviado', async () => {
        dono(base({ hp: 10, mp: 20 }))
        await svc.applyStats('p1', CONTA, { hp: 15 })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { hp: 25 })
    })

    test('hp e mp juntos', async () => {
        dono(base({ hp: 10, mp: 20 }))
        await svc.applyStats('p1', CONTA, { hp: -3, mp: -4 })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { hp: 7, mp: 16 })
    })

    test('400 sem hp/mp', async () => {
        dono()
        await expect(svc.applyStats('p1', CONTA, {})).rejects.toMatchObject({ status: 400 })
        await expect(svc.applyStats('p1', CONTA, undefined)).rejects.toMatchObject({ status: 400 })
    })

    test.each([['10'], [1.5], [NaN], [null], [{}]])('RISCO: valor inválido %p => 400 e nada gravado', async (v) => {
        dono()
        await expect(svc.applyStats('p1', CONTA, { hp: v })).rejects.toMatchObject({ status: 400 })
        expect(repo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('personagem que chega a hp 0 vira "down"', async () => {
        dono(base({ hp: 5 }))
        const r = await svc.applyStats('p1', CONTA, { hp: -5 })
        expect(r.estado).toBe('down')
    })
})
