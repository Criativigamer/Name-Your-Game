import { jest } from '@jest/globals'

const repo = {
    findSkillsByPersonagem: jest.fn(), findSkillsByInimigo: jest.fn(), findSkillById: jest.fn(),
    updateSkillById: jest.fn(), findInimigoComConta: jest.fn()
}
const pRepo = { findPersonagemComConta: jest.fn(), updatePersonagemById: jest.fn(), listPersonagensByRun: jest.fn() }
const img = { salvarImagem: jest.fn(), removerImagem: jest.fn(), copiarImagem: jest.fn() }
jest.unstable_mockModule('../../repository/skill.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../../repository/personagem.repository.js', () => ({ ...pRepo }))
jest.unstable_mockModule('../../utils/imagem.js', () => ({ ...img }))

const svc = await import('../../services/skill.services.js')

const CONTA = 'conta-1'
const arquivo = { buffer: Buffer.from('png') }
const skillP = (over = {}) => ({
    id: 's1', codigo: 'bola_de_fogo', nome: null, img: null, personalizado: false,
    dmg: 25, cost: 15, personagem_id: 'p1', inimigo_id: null, ...over
})
const skillI = (over = {}) => ({
    id: 's2', codigo: 'gosma', nome: null, img: null, personalizado: false,
    dmg: 6, cost: 0, personagem_id: null, inimigo_id: 'i1', ...over
})
const donoP = (p = { id: 'p1', hp: 50, mp: 20 }, conta_id = CONTA) =>
    pRepo.findPersonagemComConta.mockResolvedValue({ personagem: p, conta_id })
const donoI = (conta_id = CONTA) => repo.findInimigoComConta.mockResolvedValue({ inimigo: { id: 'i1' }, conta_id })

beforeEach(() => {
    repo.updateSkillById.mockImplementation(async (id, d) => ({ ...skillP(), ...d }))
    img.salvarImagem.mockResolvedValue('/uploads/c/nova.png')
})

describe('API do módulo', () => {
    test('RISCO: não existem mais criação/edição/remoção de skill pelo cliente (dmg/cost são fixos)', () => {
        expect(Object.keys(svc).sort()).toEqual(['getSkill', 'listByOwner', 'updateAparencia', 'useSkill'])
    })
})

describe('listByOwner / getSkill', () => {
    test('usa a consulta certa por dono e aplica o padrão do catálogo', async () => {
        donoP(); donoI()
        repo.findSkillsByPersonagem.mockResolvedValue([skillP()])
        repo.findSkillsByInimigo.mockResolvedValue([skillI({ nome: 'Meu Cuspe', personalizado: true })])
        expect((await svc.listByOwner('personagem', 'p1', CONTA))[0]).toMatchObject({ nome: 'Bola de Fogo', personalizado: false })
        expect((await svc.listByOwner('inimigo', 'i1', CONTA))[0]).toMatchObject({ nome: 'Meu Cuspe' })
    })

    test('RISCO: 403 ao listar skills de outra conta', async () => {
        donoP(undefined, 'outra')
        await expect(svc.listByOwner('personagem', 'p1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(repo.findSkillsByPersonagem).not.toHaveBeenCalled()
    })

    test('401 sem contaId; 400 para ownerType inválido', async () => {
        await expect(svc.listByOwner('personagem', 'p1', undefined)).rejects.toMatchObject({ status: 401 })
        await expect(svc.listByOwner('boss', 'x', CONTA)).rejects.toMatchObject({ status: 400 })
    })

    test('getSkill: 404, 403 e skill de inimigo valida o dono pelo inimigo', async () => {
        repo.findSkillById.mockResolvedValue(null)
        await expect(svc.getSkill('x', CONTA)).rejects.toMatchObject({ status: 404 })

        repo.findSkillById.mockResolvedValue(skillP())
        donoP(undefined, 'outra')
        await expect(svc.getSkill('s1', CONTA)).rejects.toMatchObject({ status: 403 })

        repo.findSkillById.mockResolvedValue(skillI())
        donoI()
        expect(await svc.getSkill('s2', CONTA)).toMatchObject({ id: 's2', nome: 'Gosma' })
        expect(repo.findInimigoComConta).toHaveBeenCalledWith('i1')
    })
})

describe('updateAparencia (pop-up da skill)', () => {
    beforeEach(() => { repo.findSkillById.mockResolvedValue(skillP()); donoP() })

    test('vazio => padrão + personalizado', async () => {
        const r = await svc.updateAparencia('s1', CONTA, {}, undefined)
        expect(repo.updateSkillById).toHaveBeenCalledWith('s1', { nome: null, img: null, personalizado: true })
        expect(r).toMatchObject({ nome: 'Bola de Fogo', dmg: 25, cost: 15 })
    })

    test('RISCO (mass assignment): dmg, cost, descricao, codigo e donos enviados são IGNORADOS', async () => {
        await svc.updateAparencia('s1', CONTA, {
            nome: 'Fogão', dmg: 99999, cost: 0, descricao: 'x', codigo: 'x', personagem_id: 'outro', inimigo_id: 'y', id: 'hack'
        })
        expect(repo.updateSkillById).toHaveBeenCalledWith('s1', { nome: 'Fogão', img: null, personalizado: true })
    })

    test('com imagem: salva, grava e apaga a antiga', async () => {
        repo.findSkillById.mockResolvedValue(skillP({ img: '/uploads/c/velha.png', personalizado: true }))
        await svc.updateAparencia('s1', CONTA, { nome: 'Fogão' }, arquivo)
        expect(repo.updateSkillById).toHaveBeenCalledWith('s1', { nome: 'Fogão', img: '/uploads/c/nova.png', personalizado: true })
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/velha.png')
    })

    test('RISCO: 403 em skill de outra conta (nada salvo em disco ou banco); 404 inexistente', async () => {
        donoP(undefined, 'outra')
        await expect(svc.updateAparencia('s1', CONTA, { nome: 'x' }, arquivo)).rejects.toMatchObject({ status: 403 })
        expect(img.salvarImagem).not.toHaveBeenCalled()
        expect(repo.updateSkillById).not.toHaveBeenCalled()

        repo.findSkillById.mockResolvedValue(null)
        await expect(svc.updateAparencia('x', CONTA, {}, undefined)).rejects.toMatchObject({ status: 404 })
    })

    test('nome inválido => 400 sem gravar', async () => {
        await expect(svc.updateAparencia('s1', CONTA, { nome: 'a'.repeat(500) })).rejects.toMatchObject({ status: 400 })
        expect(repo.updateSkillById).not.toHaveBeenCalled()
    })
})

describe('useSkill', () => {
    beforeEach(() => {
        repo.findSkillById.mockResolvedValue(skillP({ cost: 4, dmg: 10 }))
        pRepo.updatePersonagemById.mockImplementation(async (id, d) => ({ id, ...d }))
    })

    test('desconta o custo e devolve dano e mp restante (nome com padrão aplicado)', async () => {
        donoP({ id: 'p1', hp: 50, mp: 10 })
        const r = await svc.useSkill('s1', CONTA)
        expect(pRepo.updatePersonagemById).toHaveBeenCalledWith('p1', { mp: 6 })
        expect(r).toEqual({ skill: 'Bola de Fogo', dmg: 10, custo: 4, mpRestante: 6 })
    })

    test('usa o nome personalizado quando existe', async () => {
        repo.findSkillById.mockResolvedValue(skillP({ cost: 4, dmg: 10, nome: 'Fogão' }))
        donoP({ id: 'p1', hp: 50, mp: 10 })
        expect((await svc.useSkill('s1', CONTA)).skill).toBe('Fogão')
    })

    test('limite: mp exatamente igual ao custo é permitido e zera', async () => {
        donoP({ id: 'p1', hp: 50, mp: 4 })
        expect((await svc.useSkill('s1', CONTA)).mpRestante).toBe(0)
    })

    test('RISCO: mp insuficiente => 409 e mp NÃO é alterado', async () => {
        donoP({ id: 'p1', hp: 50, mp: 3 })
        await expect(svc.useSkill('s1', CONTA)).rejects.toMatchObject({ status: 409 })
        expect(pRepo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('RISCO: personagem caído (hp 0) não usa skill', async () => {
        donoP({ id: 'p1', hp: 0, mp: 99 })
        await expect(svc.useSkill('s1', CONTA)).rejects.toMatchObject({ status: 409 })
        expect(pRepo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('RISCO: skill de inimigo não pode ser usada por esta rota (400)', async () => {
        repo.findSkillById.mockResolvedValue(skillI())
        donoI()
        await expect(svc.useSkill('s2', CONTA)).rejects.toMatchObject({ status: 400 })
        expect(pRepo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('RISCO: 403 ao usar skill de personagem de outra conta', async () => {
        donoP({ id: 'p1', hp: 50, mp: 10 }, 'outra')
        await expect(svc.useSkill('s1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(pRepo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('cost e dmg nulos contam como 0', async () => {
        repo.findSkillById.mockResolvedValue(skillP({ cost: null, dmg: null }))
        donoP({ id: 'p1', hp: 50, mp: 10 })
        expect(await svc.useSkill('s1', CONTA)).toMatchObject({ dmg: 0, custo: 0, mpRestante: 10 })
    })

    test.todo('useSkill: leitura+escrita de mp não é atômica (duas chamadas simultâneas podem gastar mp que não existe)')
})