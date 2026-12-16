import { jest } from '@jest/globals'

const repo = {
    buscarPersonagensDaRun: jest.fn(),
    findPersonagemComConta: jest.fn(),
    updatePersonagemById: jest.fn(),
    atualizarStatus: jest.fn(),
    restaurarStatusDaRun: jest.fn(),
}
const runRepo = { buscarRunPorId: jest.fn() }
const img = { salvarImagem: jest.fn(), removerImagem: jest.fn(), copiarImagem: jest.fn() }

jest.unstable_mockModule('../src/server/repository/personagem.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../src/server/repository/run.repository.js', () => ({ ...runRepo }))
jest.unstable_mockModule('../src/server/utils/imagem.js', () => ({ ...img }))

const svc = await import('../src/server/services/personagem.services.js')

const CONTA = '11111111-1111-4111-8111-111111111111'
const arquivo = { buffer: Buffer.from('png') }
const base = (over = {}) => ({
    id: 'p1',
    run_id: 'run-1',
    codigo: 'guerreiro',
    nome: null,
    img_idle: null,
    img_act: null,
    img_down: null,
    personalizado: false,
    ordem: 0,
    hp: 120,
    hpMax: 120,
    mp: 30,
    mpMax: 30,
    ...over,
})
const dono = (p = base(), conta_id = CONTA) => repo.findPersonagemComConta.mockResolvedValue({ personagem: p, conta_id })

beforeEach(() => {
    repo.updatePersonagemById.mockImplementation(async (id, d) => ({ ...base(), ...d }))
    img.salvarImagem.mockResolvedValue('/uploads/c/nova.png')
})

describe('autorização', () => {
    test('401 sem contaId; 404 inexistente', async () => {
        await expect(svc.getPersonagem('p1', undefined)).rejects.toMatchObject({ status: 401 })
        repo.findPersonagemComConta.mockResolvedValue(null)
        await expect(svc.getPersonagem('x', CONTA)).rejects.toMatchObject({ status: 404 })
    })

    test('RISCO: 403 para personagem de outra conta; nada é gravado nem salvo em disco', async () => {
        dono(base(), 'outra-conta')
        await expect(svc.updateAparencia('p1', CONTA, { nome: 'x' }, { img_idle: [arquivo] })).rejects.toMatchObject({ status: 403 })
        expect(repo.updatePersonagemById).not.toHaveBeenCalled()
        expect(img.salvarImagem).not.toHaveBeenCalled()
    })

    test('listByRun valida conta e posse da run', async () => {
        await expect(svc.listByRun('run-1', undefined)).rejects.toMatchObject({ status: 401 })
        runRepo.buscarRunPorId.mockResolvedValue(null)
        await expect(svc.listByRun('run-1', CONTA)).rejects.toMatchObject({ status: 404 })
        runRepo.buscarRunPorId.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.listByRun('run-1', CONTA)).rejects.toMatchObject({ status: 403 })
    })
})

describe('leitura e updateAparencia (multi-sprite)', () => {
    test('personagem padrão aplica fallback de catálogo e act/down => idle', async () => {
        dono()
        expect(await svc.getPersonagem('p1', CONTA)).toMatchObject({
            nome: 'Guerreiro',
            img_idle: '/assets/default/personagens/guerreiro.png',
            img_act: '/assets/default/personagens/guerreiro.png',
            img_down: '/assets/default/personagens/guerreiro.png',
            estado: 'idle',
        })
    })

    test('editar só o nome preserva sprites existentes (não apaga)', async () => {
        dono(base({ img_idle: '/uploads/c/velha.png', personalizado: true }))
        const r = await svc.updateAparencia('p1', CONTA, { nome: 'Conan' }, {})
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', {
            nome: 'Conan',
            img_idle: '/uploads/c/velha.png',
            img_act: null,
            img_down: null,
            personalizado: true,
        })
        expect(img.removerImagem).not.toHaveBeenCalled()
        expect(r.nome).toBe('Conan')
    })

    test('enviar novo img_idle salva, grava e remove apenas o antigo', async () => {
        dono(base({ img_idle: '/uploads/c/velha.png', img_act: '/uploads/c/act.png', personalizado: true }))
        await svc.updateAparencia('p1', CONTA, { nome: 'Zé' }, { img_idle: [arquivo] })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', {
            nome: 'Zé',
            img_idle: '/uploads/c/nova.png',
            img_act: '/uploads/c/act.png',
            img_down: null,
            personalizado: true,
        })
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/velha.png')
    })

    test('RISCO (mass assignment): hp/mp/codigo/run_id no body são ignorados', async () => {
        dono()
        await svc.updateAparencia('p1', CONTA, { nome: 'Zé', hp: 9999, mp: 9999, codigo: 'mago', run_id: 'outra' }, {})
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', {
            nome: 'Zé',
            img_idle: null,
            img_act: null,
            img_down: null,
            personalizado: true,
        })
    })
})
