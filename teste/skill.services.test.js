import { jest } from '@jest/globals'

const repo = {
    findSkillsByPersonagem: jest.fn(), findSkillsByInimigo: jest.fn(), findSkillById: jest.fn(),
    insertSkill: jest.fn(), updateSkillById: jest.fn(), deleteSkillById: jest.fn(), findInimigoComConta: jest.fn()
}
const pRepo = { findPersonagemComConta: jest.fn(), updatePersonagemById: jest.fn(), listPersonagensByRun: jest.fn() }
jest.unstable_mockModule('../../repository/skill.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../../repository/personagem.repository.js', () => ({ ...pRepo }))

const svc = await import('../../services/skill.services.js')

const CONTA = 'conta-1'
const skillP = (over = {}) => ({ id: 's1', nome: 'Fogo', img: 'f.png', dmg: 10, cost: 4, personagem_id: 'p1', inimigo_id: null, ...over })
const skillI = (over = {}) => ({ id: 's2', nome: 'Mordida', img: 'm.png', dmg: 3, cost: 0, personagem_id: null, inimigo_id: 'i1', ...over })
const donoP = (p = { id: 'p1', hp: 50, mp: 10 }, conta_id = CONTA) =>
    pRepo.findPersonagemComConta.mockResolvedValue({ personagem: p, conta_id })
const donoI = (conta_id = CONTA) =>
    repo.findInimigoComConta.mockResolvedValue({ inimigo: { id: 'i1' }, conta_id })

describe('createSkill (RF001)', () => {
    beforeEach(() => {
        donoP(); donoI()
        repo.insertSkill.mockImplementation(async (d) => ({ id: 'novo', ...d }))
    })
    const body = (over = {}) => ({ ownerType: 'personagem', ownerId: 'p1', nome: 'Fogo', img: 'f.png', dmg: 5, cost: 2, ...over })

    test('401 sem contaId', async () => {
        await expect(svc.createSkill(undefined, body())).rejects.toMatchObject({ status: 401 })
        expect(repo.insertSkill).not.toHaveBeenCalled()
    })

    test.each([
        ['sem ownerId', { ownerId: undefined }],
        ['ownerType inválido', { ownerType: 'admin' }],
        ['sem nome', { nome: undefined }],
        ['sem img', { img: undefined }],
        ['dmg negativo', { dmg: -1 }],
        ['cost negativo', { cost: -5 }],
        ['dmg decimal', { dmg: 1.5 }],
        ['cost string', { cost: '3' }]
    ])('400: %s (nada é inserido)', async (_, over) => {
        await expect(svc.createSkill(CONTA, body(over))).rejects.toMatchObject({ status: 400 })
        expect(repo.insertSkill).not.toHaveBeenCalled()
    })

    test('skill de personagem: só personagem_id preenchido (respeita o CHECK de um dono)', async () => {
        await svc.createSkill(CONTA, body())
        const gravado = repo.insertSkill.mock.calls[0][0]
        expect(gravado.personagem_id).toBe('p1')
        expect(gravado.inimigo_id).toBeNull()
    })

    test('skill de inimigo: só inimigo_id preenchido', async () => {
        await svc.createSkill(CONTA, body({ ownerType: 'inimigo', ownerId: 'i1' }))
        const gravado = repo.insertSkill.mock.calls[0][0]
        expect(gravado.inimigo_id).toBe('i1')
        expect(gravado.personagem_id).toBeNull()
    })

    test('RISCO (mass assignment): id e donos enviados no body não sobrescrevem o dono validado', async () => {
        await svc.createSkill(CONTA, body({ id: 'hack', personagem_id: 'de-outra-conta', inimigo_id: 'x' }))
        const gravado = repo.insertSkill.mock.calls[0][0]
        expect(gravado).not.toHaveProperty('id')
        expect(gravado.personagem_id).toBe('p1')
        expect(gravado.inimigo_id).toBeNull()
    })

    test('RISCO: 403 ao criar skill em personagem ou inimigo de outra conta', async () => {
        donoP(undefined, 'outra')
        await expect(svc.createSkill(CONTA, body())).rejects.toMatchObject({ status: 403 })
        donoI('outra')
        await expect(svc.createSkill(CONTA, body({ ownerType: 'inimigo', ownerId: 'i1' }))).rejects.toMatchObject({ status: 403 })
        expect(repo.insertSkill).not.toHaveBeenCalled()
    })

    test('404 se o dono não existe', async () => {
        pRepo.findPersonagemComConta.mockResolvedValue(null)
        await expect(svc.createSkill(CONTA, body())).rejects.toMatchObject({ status: 404 })
    })

    test('dmg/cost 0 são válidos', async () => {
        await expect(svc.createSkill(CONTA, body({ dmg: 0, cost: 0 }))).resolves.toBeDefined()
    })
})

describe('listByOwner / getSkill', () => {
    test('usa a consulta certa para cada tipo de dono', async () => {
        donoP(); donoI()
        repo.findSkillsByPersonagem.mockResolvedValue(['p'])
        repo.findSkillsByInimigo.mockResolvedValue(['i'])
        expect(await svc.listByOwner('personagem', 'p1', CONTA)).toEqual(['p'])
        expect(await svc.listByOwner('inimigo', 'i1', CONTA)).toEqual(['i'])
    })

    test('RISCO: 403 ao listar skills de outra conta', async () => {
        donoP(undefined, 'outra')
        await expect(svc.listByOwner('personagem', 'p1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(repo.findSkillsByPersonagem).not.toHaveBeenCalled()
    })

    test('400 para ownerType inválido', async () => {
        await expect(svc.listByOwner('boss', 'x', CONTA)).rejects.toMatchObject({ status: 400 })
    })

    test('getSkill: 404 e 403', async () => {
        repo.findSkillById.mockResolvedValue(null)
        await expect(svc.getSkill('x', CONTA)).rejects.toMatchObject({ status: 404 })
        repo.findSkillById.mockResolvedValue(skillP())
        donoP(undefined, 'outra')
        await expect(svc.getSkill('s1', CONTA)).rejects.toMatchObject({ status: 403 })
    })

    test('getSkill de inimigo valida o dono pelo inimigo', async () => {
        repo.findSkillById.mockResolvedValue(skillI())
        donoI()
        expect(await svc.getSkill('s2', CONTA)).toMatchObject({ id: 's2' })
        expect(repo.findInimigoComConta).toHaveBeenCalledWith('i1')
        expect(pRepo.findPersonagemComConta).not.toHaveBeenCalled()
    })
})

describe('updateSkill / removeSkill', () => {
    beforeEach(() => {
        repo.findSkillById.mockResolvedValue(skillP())
        donoP()
        repo.updateSkillById.mockImplementation(async (id, d) => ({ id, ...d }))
    })

    test('RISCO (mass assignment): não é possível trocar o dono nem o id via update', async () => {
        await svc.updateSkill('s1', CONTA, { nome: 'Novo', personagem_id: 'outro', inimigo_id: 'x', id: 'hack' })
        expect(repo.updateSkillById).toHaveBeenCalledWith('s1', { nome: 'Novo' })
    })

    test('400 sem campos válidos ou com número inválido', async () => {
        await expect(svc.updateSkill('s1', CONTA, { personagem_id: 'x' })).rejects.toMatchObject({ status: 400 })
        await expect(svc.updateSkill('s1', CONTA, { dmg: -1 })).rejects.toMatchObject({ status: 400 })
        expect(repo.updateSkillById).not.toHaveBeenCalled()
    })

    test('RISCO: 403 não altera nem apaga skill de outra conta', async () => {
        donoP(undefined, 'outra')
        await expect(svc.updateSkill('s1', CONTA, { nome: 'x' })).rejects.toMatchObject({ status: 403 })
        await expect(svc.removeSkill('s1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(repo.updateSkillById).not.toHaveBeenCalled()
        expect(repo.deleteSkillById).not.toHaveBeenCalled()
    })

    test('404 para skill inexistente em update e delete', async () => {
        repo.findSkillById.mockResolvedValue(null)
        await expect(svc.updateSkill('x', CONTA, { nome: 'a' })).rejects.toMatchObject({ status: 404 })
        await expect(svc.removeSkill('x', CONTA)).rejects.toMatchObject({ status: 404 })
        expect(repo.deleteSkillById).not.toHaveBeenCalled()
    })

    test('dono remove a própria skill', async () => {
        await svc.removeSkill('s1', CONTA)
        expect(repo.deleteSkillById).toHaveBeenCalledWith('s1')
    })
})

describe('useSkill', () => {
    beforeEach(() => {
        repo.findSkillById.mockResolvedValue(skillP())
        pRepo.updatePersonagemById.mockImplementation(async (id, d) => ({ id, ...d }))
    })

    test('desconta o custo e devolve dano e mp restante', async () => {
        donoP({ id: 'p1', hp: 50, mp: 10 })
        const r = await svc.useSkill('s1', CONTA)
        expect(pRepo.updatePersonagemById).toHaveBeenCalledWith('p1', { mp: 6 })
        expect(r).toEqual({ skill: 'Fogo', dmg: 10, custo: 4, mpRestante: 6 })
    })

    test('limite: mp exatamente igual ao custo é permitido e zera', async () => {
        donoP({ id: 'p1', hp: 50, mp: 4 })
        const r = await svc.useSkill('s1', CONTA)
        expect(r.mpRestante).toBe(0)
    })

    test('RISCO: mp insuficiente => 409 e mp NÃO é alterado (sem mp negativo)', async () => {
        donoP({ id: 'p1', hp: 50, mp: 3 })
        await expect(svc.useSkill('s1', CONTA)).rejects.toMatchObject({ status: 409 })
        expect(pRepo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('RISCO: personagem caído (hp 0) não pode usar skill', async () => {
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

    test('RISCO: 403 ao usar skill de personagem de outra conta (mp alheio intacto)', async () => {
        donoP({ id: 'p1', hp: 50, mp: 10 }, 'outra')
        await expect(svc.useSkill('s1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(pRepo.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('cost e dmg nulos contam como 0', async () => {
        repo.findSkillById.mockResolvedValue(skillP({ cost: null, dmg: null }))
        donoP({ id: 'p1', hp: 50, mp: 10 })
        const r = await svc.useSkill('s1', CONTA)
        expect(r).toMatchObject({ dmg: 0, custo: 0, mpRestante: 10 })
    })

    test.todo('useSkill: leitura+escrita de mp não é atômica (duas chamadas simultâneas podem gastar mp que não existe)')
})
