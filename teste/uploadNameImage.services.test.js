import { jest } from '@jest/globals'

const repo = {
    findPersonagemComConta: jest.fn(), findInimigoComConta: jest.fn(), updatePersonagemById: jest.fn(),
    insertSkill: jest.fn(), findSkillById: jest.fn(), updateSkillById: jest.fn()
}
jest.unstable_mockModule('../../repository/uploadNameImage.repository.js', () => ({ ...repo }))

const svc = await import('../../services/uploadNameImage.services.js')

const CONTA = 'conta-1'
const pers = (over = {}) => ({ id: 'p1', img_idle: 'a', img_act: 'a', img_down: 'a', ...over })
const donoP = (p = pers(), conta_id = CONTA) => repo.findPersonagemComConta.mockResolvedValue({ dono: p, conta_id })
const donoI = (conta_id = CONTA) => repo.findInimigoComConta.mockResolvedValue({ dono: { id: 'i1' }, conta_id })

describe('editPersonagem', () => {
    beforeEach(() => repo.updatePersonagemById.mockImplementation(async (id, d) => ({ id, ...d })))

    test('401 / 404 / 403', async () => {
        await expect(svc.editPersonagem('p1', undefined, { nome: 'x' })).rejects.toMatchObject({ status: 401 })
        repo.findPersonagemComConta.mockResolvedValue(null)
        await expect(svc.editPersonagem('p1', CONTA, { nome: 'x' })).rejects.toMatchObject({ status: 404 })
        donoP(pers(), 'outra')
        await expect(svc.editPersonagem('p1', CONTA, { nome: 'x' })).rejects.toMatchObject({ status: 403 })
        expect(repo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('RISCO (mass assignment): hp/mp/run_id são ignorados; 400 se nada válido', async () => {
        donoP()
        await expect(svc.editPersonagem('p1', CONTA, { hp: 999 })).rejects.toMatchObject({ status: 400 })
        await svc.editPersonagem('p1', CONTA, { nome: 'N', hp: 999, run_id: 'x' })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: 'N' })
    })

    test('act/down acompanham idle apenas se não eram personalizadas', async () => {
        donoP(pers({ img_act: 'custom' }))
        await svc.editPersonagem('p1', CONTA, { img_idle: 'b' })
        expect(repo.updatePersonagemById).toHaveBeenCalledWith('p1', { img_idle: 'b', img_down: 'b' })
    })
})

describe('addSkill', () => {
    const body = (over = {}) => ({ ownerType: 'personagem', ownerId: 'p1', nome: 'Fogo', img: 'f.png', ...over })
    beforeEach(() => {
        donoP(); donoI()
        repo.insertSkill.mockImplementation(async (d) => ({ id: 'novo', ...d }))
    })

    test.each([
        ['ownerType inválido', { ownerType: 'x' }],
        ['sem ownerId', { ownerId: undefined }],
        ['sem nome', { nome: undefined }],
        ['sem img', { img: undefined }]
    ])('400: %s', async (_, over) => {
        await expect(svc.addSkill(CONTA, body(over))).rejects.toMatchObject({ status: 400 })
        expect(repo.insertSkill).not.toHaveBeenCalled()
    })

    test('define apenas um dono (CHECK do schema) e ignora campos de dono do body', async () => {
        await svc.addSkill(CONTA, body({ personagem_id: 'outro', id: 'hack' }))
        const g = repo.insertSkill.mock.calls[0][0]
        expect(g).toMatchObject({ personagem_id: 'p1', inimigo_id: null })
        expect(g).not.toHaveProperty('id')

        await svc.addSkill(CONTA, body({ ownerType: 'inimigo', ownerId: 'i1' }))
        expect(repo.insertSkill.mock.calls[1][0]).toMatchObject({ personagem_id: null, inimigo_id: 'i1' })
    })

    test('RISCO: 403 em dono de outra conta', async () => {
        donoP(pers(), 'outra')
        await expect(svc.addSkill(CONTA, body())).rejects.toMatchObject({ status: 403 })
        donoI('outra')
        await expect(svc.addSkill(CONTA, body({ ownerType: 'inimigo', ownerId: 'i1' }))).rejects.toMatchObject({ status: 403 })
        expect(repo.insertSkill).not.toHaveBeenCalled()
    })
})

describe('editSkill', () => {
    beforeEach(() => repo.updateSkillById.mockImplementation(async (id, d) => ({ id, ...d })))

    test('404 se a skill não existe', async () => {
        repo.findSkillById.mockResolvedValue(null)
        await expect(svc.editSkill('x', CONTA, { nome: 'a' })).rejects.toMatchObject({ status: 404 })
    })

    test('deduz o tipo do dono pela skill (personagem x inimigo)', async () => {
        repo.findSkillById.mockResolvedValue({ id: 's1', personagem_id: 'p1', inimigo_id: null })
        donoP()
        await svc.editSkill('s1', CONTA, { nome: 'Novo' })
        expect(repo.findPersonagemComConta).toHaveBeenCalledWith('p1')
        expect(repo.findInimigoComConta).not.toHaveBeenCalled()

        repo.findSkillById.mockResolvedValue({ id: 's2', personagem_id: null, inimigo_id: 'i1' })
        donoI()
        await svc.editSkill('s2', CONTA, { nome: 'Novo' })
        expect(repo.findInimigoComConta).toHaveBeenCalledWith('i1')
    })

    test('RISCO: 403 em skill de outra conta e dono não pode ser trocado', async () => {
        repo.findSkillById.mockResolvedValue({ id: 's1', personagem_id: 'p1', inimigo_id: null })
        donoP(pers(), 'outra')
        await expect(svc.editSkill('s1', CONTA, { nome: 'x' })).rejects.toMatchObject({ status: 403 })

        donoP()
        await svc.editSkill('s1', CONTA, { nome: 'ok', personagem_id: 'roubado', inimigo_id: 'x' })
        expect(repo.updateSkillById).toHaveBeenCalledTimes(1)
        expect(repo.updateSkillById).toHaveBeenCalledWith('s1', { nome: 'ok' })
    })

    test('400 sem campos válidos', async () => {
        repo.findSkillById.mockResolvedValue({ id: 's1', personagem_id: 'p1', inimigo_id: null })
        donoP()
        await expect(svc.editSkill('s1', CONTA, { personagem_id: 'x' })).rejects.toMatchObject({ status: 400 })
    })

    test.todo('editSkill não valida dmg/cost (negativos passam) — divergente de skill.services.updateSkill')
})
