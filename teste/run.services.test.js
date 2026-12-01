import { jest } from '@jest/globals'

const repo = {
    insertRun: jest.fn(), insertPersonagens: jest.fn(), findRunsByConta: jest.fn(),
    findRunById: jest.fn(), updateRunById: jest.fn(), findPersonagensByRun: jest.fn(),
    findInimigosByRun: jest.fn(), resetRunData: jest.fn()
}
const enemy = { chooseEnemyAction: jest.fn() }
jest.unstable_mockModule('../../repository/run.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../../services/enemy.services.js', () => ({ ...enemy }))

const svc = await import('../../services/run.services.js')

const CONTA = 'conta-1'
const runBase = (over = {}) => ({ id: 'run-1', conta_id: CONTA, status: 'ativa', turnoAtual: 0, ...over })

describe('createRun', () => {
    test('401 sem contaId e nada é criado', async () => {
        await expect(svc.createRun(undefined)).rejects.toMatchObject({ status: 401 })
        expect(repo.insertRun).not.toHaveBeenCalled()
    })

    test('cria run ativa, turno 0, data ISO e EXATAMENTE 3 personagens padrão da run', async () => {
        repo.insertRun.mockResolvedValue(runBase())
        repo.insertPersonagens.mockImplementation(async (l) => l)

        const r = await svc.createRun(CONTA)

        expect(repo.insertRun).toHaveBeenCalledWith(expect.objectContaining({
            conta_id: CONTA, status: 'ativa', turnoAtual: 0,
            iniciadaEM: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)
        }))
        const lista = repo.insertPersonagens.mock.calls[0][0]
        expect(lista).toHaveLength(3)
        lista.forEach((p) => {
            expect(p.run_id).toBe('run-1')
            expect(p.hp).toBeGreaterThan(0)
            expect(p.img_idle && p.img_act && p.img_down).toBeTruthy()
        })
        expect(r.inimigos).toEqual([])
    })
})

describe('isolamento entre contas (RF005)', () => {
    test.each([
        ['resumeRun'], ['pauseRun'], ['resetRun'], ['nextTurn']
    ])('RISCO: %s retorna 403 para run de outra conta e não altera nada', async (fn) => {
        repo.findRunById.mockResolvedValue(runBase({ conta_id: 'outra-conta' }))

        await expect(svc[fn]('run-1', CONTA)).rejects.toMatchObject({ status: 403 })

        expect(repo.updateRunById).not.toHaveBeenCalled()
        expect(repo.resetRunData).not.toHaveBeenCalled()
        expect(repo.insertPersonagens).not.toHaveBeenCalled()
    })

    test.each([['resumeRun'], ['pauseRun'], ['resetRun'], ['nextTurn']])('%s: 404 se a run não existe', async (fn) => {
        repo.findRunById.mockResolvedValue(null)
        await expect(svc[fn]('x', CONTA)).rejects.toMatchObject({ status: 404 })
    })

    test.each([['resumeRun'], ['pauseRun'], ['resetRun'], ['nextTurn']])('%s: 401 sem contaId (não consulta o banco)', async (fn) => {
        await expect(svc[fn]('run-1', undefined)).rejects.toMatchObject({ status: 401 })
        expect(repo.findRunById).not.toHaveBeenCalled()
    })

    test('listRuns: 401 sem contaId; com contaId filtra por ela', async () => {
        await expect(svc.listRuns(undefined)).rejects.toMatchObject({ status: 401 })
        repo.findRunsByConta.mockResolvedValue([])
        await svc.listRuns(CONTA)
        expect(repo.findRunsByConta).toHaveBeenCalledWith(CONTA)
    })
})

describe('resumeRun / pauseRun', () => {
    test('reativa run pausada', async () => {
        repo.findRunById.mockResolvedValue(runBase({ status: 'pausada' }))
        repo.updateRunById.mockResolvedValue(runBase())
        repo.findPersonagensByRun.mockResolvedValue([])
        repo.findInimigosByRun.mockResolvedValue([])

        await svc.resumeRun('run-1', CONTA)

        expect(repo.updateRunById).toHaveBeenCalledWith('run-1', { status: 'ativa' })
    })

    test('run já ativa não gera update desnecessário', async () => {
        repo.findRunById.mockResolvedValue(runBase())
        repo.findPersonagensByRun.mockResolvedValue([])
        repo.findInimigosByRun.mockResolvedValue([])
        await svc.resumeRun('run-1', CONTA)
        expect(repo.updateRunById).not.toHaveBeenCalled()
    })

    test('pauseRun grava status pausada', async () => {
        repo.findRunById.mockResolvedValue(runBase())
        repo.updateRunById.mockResolvedValue(runBase({ status: 'pausada' }))
        await svc.pauseRun('run-1', CONTA)
        expect(repo.updateRunById).toHaveBeenCalledWith('run-1', { status: 'pausada' })
    })
})

describe('resetRun (UC006)', () => {
    test('apaga dados ANTES de recriar os 3 personagens padrão', async () => {
        repo.findRunById.mockResolvedValue(runBase())
        repo.insertPersonagens.mockImplementation(async (l) => l)

        const r = await svc.resetRun('run-1', CONTA)

        expect(repo.resetRunData).toHaveBeenCalledWith('run-1')
        expect(repo.resetRunData.mock.invocationCallOrder[0])
            .toBeLessThan(repo.insertPersonagens.mock.invocationCallOrder[0])
        expect(repo.insertPersonagens.mock.calls[0][0]).toHaveLength(3)
        expect(r.inimigos).toEqual([])
    })
})

describe('nextTurn (RF006 + RF004)', () => {
    const personagens = [{ id: 'p1', nome: 'A' }, { id: 'p2', nome: 'B' }]
    const inimigos = [{ id: 'i1', nome: 'Slime' }]

    function setup(turnoAtual, over = {}) {
        repo.findRunById.mockResolvedValue(runBase({ turnoAtual, ...over }))
        repo.findPersonagensByRun.mockResolvedValue(personagens)
        repo.findInimigosByRun.mockResolvedValue(inimigos)
        repo.updateRunById.mockResolvedValue({})
        enemy.chooseEnemyAction.mockResolvedValue({ tipo: 'skill', skillId: 's1' })
    }

    test.each([['pausada'], ['resetada']])('RISCO: run %s não avança turno (409)', async (status) => {
        setup(0, { status })
        await expect(svc.nextTurn('run-1', CONTA)).rejects.toMatchObject({ status: 409 })
        expect(repo.updateRunById).not.toHaveBeenCalled()
    })

    test('RISCO: sem combatentes => 400 (evita divisão/módulo por zero)', async () => {
        repo.findRunById.mockResolvedValue(runBase())
        repo.findPersonagensByRun.mockResolvedValue([])
        repo.findInimigosByRun.mockResolvedValue([])
        await expect(svc.nextTurn('run-1', CONTA)).rejects.toMatchObject({ status: 400 })
        expect(repo.updateRunById).not.toHaveBeenCalled()
    })

    test('personagens agem primeiro, depois inimigos, e a ordem dá a volta', async () => {
        const atores = []
        for (const turno of [0, 1, 2, 3, 4]) {
            setup(turno)
            atores.push((await svc.nextTurn('run-1', CONTA)).ator.id)
        }
        expect(atores).toEqual(['p1', 'p2', 'i1', 'p1', 'p2'])
    })

    test('incrementa turnoAtual em 1', async () => {
        setup(7)
        const r = await svc.nextTurn('run-1', CONTA)
        expect(repo.updateRunById).toHaveBeenCalledWith('run-1', { turnoAtual: 8 })
        expect(r.turno).toBe(7)
    })

    test('IA é acionada SÓ no turno de inimigo, com o id certo', async () => {
        setup(0)
        const turnoPersonagem = await svc.nextTurn('run-1', CONTA)
        expect(enemy.chooseEnemyAction).not.toHaveBeenCalled()
        expect(turnoPersonagem.acao).toBeNull()

        setup(2)
        const turnoInimigo = await svc.nextTurn('run-1', CONTA)
        expect(enemy.chooseEnemyAction).toHaveBeenCalledWith('i1')
        expect(turnoInimigo.acao).toEqual({ tipo: 'skill', skillId: 's1' })
    })
})

describe('riscos conhecidos (documentados)', () => {
    test.todo('nextTurn: read-then-write de turnoAtual não é atômico (duas requisições simultâneas pulam/repetem turno)')
    test.todo('ordem de turno depende de uuid aleatório (sem coluna de ordem/criação)')
})
