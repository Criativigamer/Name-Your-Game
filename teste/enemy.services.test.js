import { jest } from '@jest/globals'

const repo = {
    insertInimigo: jest.fn(), findInimigoById: jest.fn(), findInimigoByTipoAndConta: jest.fn(),
    findSkillsByInimigo: jest.fn(), insertSkills: jest.fn()
}
const runRepo = { findRunById: jest.fn(), findInimigosByRun: jest.fn() }
jest.unstable_mockModule('../../repository/enemy.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../../repository/run.repository.js', () => ({ ...runRepo }))

const svc = await import('../../services/enemy.services.js')

const CONTA = 'conta-1'
const RUN = { id: 'run-1', conta_id: CONTA }

describe('registerEnemy (UC003 / RF003)', () => {
    beforeEach(() => {
        runRepo.findRunById.mockResolvedValue(RUN)
        repo.insertInimigo.mockImplementation(async (d) => ({ id: 'novo', ...d }))
    })

    test('400 sem runId ou tipo', async () => {
        await expect(svc.registerEnemy({ contaId: CONTA, tipo: 'slime' })).rejects.toMatchObject({ status: 400 })
        await expect(svc.registerEnemy({ contaId: CONTA, runId: 'run-1' })).rejects.toMatchObject({ status: 400 })
        await expect(svc.registerEnemy(undefined)).rejects.toMatchObject({ status: 400 })
    })

    test('401 sem contaId; 404 run inexistente', async () => {
        await expect(svc.registerEnemy({ runId: 'run-1', tipo: 't' })).rejects.toMatchObject({ status: 401 })
        runRepo.findRunById.mockResolvedValue(null)
        await expect(svc.registerEnemy({ contaId: CONTA, runId: 'x', tipo: 't' })).rejects.toMatchObject({ status: 404 })
    })

    test('RISCO: 403 ao criar inimigo em run de outra conta (nada é inserido)', async () => {
        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.registerEnemy({ contaId: CONTA, runId: 'run-1', tipo: 't', nome: 'n', img_idle: 'i' }))
            .rejects.toMatchObject({ status: 403 })
        expect(repo.insertInimigo).not.toHaveBeenCalled()
    })

    describe('tipo novo', () => {
        beforeEach(() => repo.findInimigoByTipoAndConta.mockResolvedValue(null))

        test.each([[{ img_idle: 'i.png' }], [{ nome: 'Slime' }]])('400 sem nome/img_idle: %j', async (extra) => {
            await expect(svc.registerEnemy({ contaId: CONTA, runId: 'run-1', tipo: 'slime', ...extra }))
                .rejects.toMatchObject({ status: 400 })
            expect(repo.insertInimigo).not.toHaveBeenCalled()
        })

        test('img_act assume img_idle quando não enviada', async () => {
            const r = await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', tipo: 'slime', nome: 'Slime', img_idle: 'i.png' })
            expect(repo.insertInimigo).toHaveBeenCalledWith({
                run_id: 'run-1', tipo: 'slime', nome: 'Slime', img_idle: 'i.png', img_act: 'i.png'
            })
            expect(r.reutilizado).toBe(false)
            expect(r.skills).toEqual([])
        })
    })

    describe('tipo repetido (RF003)', () => {
        const modelo = { id: 'old', nome: 'Slime', img_idle: 'i.png', img_act: 'a.png', tipo: 'slime' }
        const skillsModelo = [
            { id: 's1', nome: 'Bite', img: 'b.png', dmg: 5, cost: 0, descricao: 'morde', personagem_id: null, inimigo_id: 'old' }
        ]

        beforeEach(() => {
            repo.findInimigoByTipoAndConta.mockResolvedValue(modelo)
            repo.findSkillsByInimigo.mockResolvedValue(skillsModelo)
            repo.insertSkills.mockImplementation(async (l) => l)
        })

        test('busca o modelo restrito à CONTA (uploads não vazam entre contas)', async () => {
            await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', tipo: 'slime' })
            expect(repo.findInimigoByTipoAndConta).toHaveBeenCalledWith(CONTA, 'slime')
        })

        test('reaproveita nome e imagens sem exigir novo upload', async () => {
            const r = await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', tipo: 'slime' })
            expect(repo.insertInimigo).toHaveBeenCalledWith({
                run_id: 'run-1', tipo: 'slime', nome: 'Slime', img_idle: 'i.png', img_act: 'a.png'
            })
            expect(r.reutilizado).toBe(true)
        })

        test('valores enviados sobrescrevem os do modelo', async () => {
            await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', tipo: 'slime', nome: 'Slime Rei' })
            expect(repo.insertInimigo).toHaveBeenCalledWith(expect.objectContaining({ nome: 'Slime Rei', img_idle: 'i.png' }))
        })

        test('RISCO: skills são CLONADAS sem id antigo, apontando só para o novo inimigo', async () => {
            await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', tipo: 'slime' })
            expect(repo.insertSkills).toHaveBeenCalledWith([
                { nome: 'Bite', img: 'b.png', dmg: 5, cost: 0, descricao: 'morde', inimigo_id: 'novo' }
            ])
            const clone = repo.insertSkills.mock.calls[0][0][0]
            expect(clone).not.toHaveProperty('id')
            expect(clone).not.toHaveProperty('personagem_id') // respeita o CHECK de um único dono
        })

        test('modelo sem skills não chama insertSkills', async () => {
            repo.findSkillsByInimigo.mockResolvedValue([])
            await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', tipo: 'slime' })
            expect(repo.insertSkills).not.toHaveBeenCalled()
        })
    })
})

describe('chooseEnemyAction (RF004)', () => {
    test('sem skills => passa o turno', async () => {
        repo.findSkillsByInimigo.mockResolvedValue([])
        expect(await svc.chooseEnemyAction('i1')).toEqual({ tipo: 'passar' })
    })

    test('escolhe somente entre as skills do inimigo (limites do sorteio)', async () => {
        const skills = [
            { id: 'a', nome: 'A', dmg: 1 }, { id: 'b', nome: 'B', dmg: 2 }, { id: 'c', nome: 'C', dmg: 3 }
        ]
        repo.findSkillsByInimigo.mockResolvedValue(skills)

        jest.spyOn(Math, 'random').mockReturnValue(0)
        expect((await svc.chooseEnemyAction('i1')).skillId).toBe('a')

        Math.random.mockReturnValue(0.999999)
        expect(await svc.chooseEnemyAction('i1')).toEqual({ tipo: 'skill', skillId: 'c', nome: 'C', dmg: 3 })
    })
})

describe('actEnemy / listEnemies', () => {
    test('404 se o inimigo não existe', async () => {
        repo.findInimigoById.mockResolvedValue(null)
        await expect(svc.actEnemy('x', CONTA)).rejects.toMatchObject({ status: 404 })
    })

    test('RISCO: 403 se o inimigo é de run de outra conta (IA não executa)', async () => {
        repo.findInimigoById.mockResolvedValue({ id: 'i1', run_id: 'run-1' })
        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.actEnemy('i1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(repo.findSkillsByInimigo).not.toHaveBeenCalled()
    })

    test('dono executa a ação', async () => {
        repo.findInimigoById.mockResolvedValue({ id: 'i1', run_id: 'run-1' })
        runRepo.findRunById.mockResolvedValue(RUN)
        repo.findSkillsByInimigo.mockResolvedValue([])
        expect(await svc.actEnemy('i1', CONTA)).toEqual({ tipo: 'passar' })
    })

    test('listEnemies: 403 para run alheia e não lista', async () => {
        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.listEnemies('run-1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(runRepo.findInimigosByRun).not.toHaveBeenCalled()
    })
})
