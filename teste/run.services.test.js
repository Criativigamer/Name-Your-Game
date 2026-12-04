import { jest } from '@jest/globals'
import { PERSONAGENS, getPersonagemBase, getSkillBase } from '../../catalog/index.js'

const repo = {
    insertRun: jest.fn(), insertPersonagens: jest.fn(), insertSkills: jest.fn(), findRunsByConta: jest.fn(),
    findRunById: jest.fn(), updateRunById: jest.fn(), findPersonagensByRun: jest.fn(), findInimigosByRun: jest.fn(),
    findImagensByRun: jest.fn(), resetRunData: jest.fn(), updatePersonagemStats: jest.fn()
}
const enemy = { chooseEnemyAction: jest.fn() }
const img = { salvarImagem: jest.fn(), removerImagem: jest.fn(), copiarImagem: jest.fn() }
jest.unstable_mockModule('../../repository/run.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../../services/enemy.services.js', () => ({ ...enemy }))
jest.unstable_mockModule('../../utils/imagem.js', () => ({ ...img }))

const svc = await import('../../services/run.services.js')

const CONTA = 'conta-1'
const runBase = (over = {}) => ({ id: 'run-1', conta_id: CONTA, status: 'ativa', turnoAtual: 0, ...over })
const pers = (over = {}) => ({ id: 'p1', codigo: 'guerreiro', nome: null, img: null, personalizado: false, hp: 10, mp: 5, ...over })
const ini = (over = {}) => ({ id: 'i1', codigo: 'slime', nome: null, img: null, personalizado: false, ...over })

describe('createRun', () => {
    test('401 sem contaId e nada é criado', async () => {
        await expect(svc.createRun(undefined)).rejects.toMatchObject({ status: 401 })
        expect(repo.insertRun).not.toHaveBeenCalled()
    })

    describe('cria a run com o elenco FIXO do catálogo', () => {
        beforeEach(() => {
            repo.insertRun.mockResolvedValue(runBase())
            repo.insertPersonagens.mockImplementation(async (l) => l.map((p, i) => ({ ...p, id: `p${i}` })))
            repo.insertSkills.mockImplementation(async (l) => l)
        })

        test('run ativa, turno 0, data ISO', async () => {
            await svc.createRun(CONTA)
            expect(repo.insertRun).toHaveBeenCalledWith(expect.objectContaining({
                conta_id: CONTA, status: 'ativa', turnoAtual: 0, iniciadaEM: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)
            }))
        })

        test('um personagem por entrada do catálogo, no padrão, com hp/mp do catálogo', async () => {
            await svc.createRun(CONTA)
            const lista = repo.insertPersonagens.mock.calls[0][0]
            expect(lista.map((p) => p.codigo)).toEqual(PERSONAGENS.map((p) => p.codigo))
            lista.forEach((p) => {
                const b = getPersonagemBase(p.codigo)
                expect(p).toMatchObject({ run_id: 'run-1', nome: null, img: null, personalizado: false, hp: b.hp, mp: b.mp })
            })
        })

        test('skills fixas de cada personagem, com stats do catálogo e UM só dono', async () => {
            await svc.createRun(CONTA)
            const skills = repo.insertSkills.mock.calls[0][0]
            const esperado = PERSONAGENS.reduce((n, p) => n + p.skills.length, 0)
            expect(skills).toHaveLength(esperado)
            skills.forEach((s) => {
                expect(s.personagem_id).toMatch(/^p\d$/)
                expect(s).not.toHaveProperty('inimigo_id')
                expect(s).toMatchObject({ dmg: getSkillBase(s.codigo).dmg, cost: getSkillBase(s.codigo).cost, nome: null, personalizado: false })
            })
        })

        test('resposta já traz nome padrão e personalizado=false (front abre o pop-up)', async () => {
            const r = await svc.createRun(CONTA)
            expect(r.personagens[0]).toMatchObject({ nome: PERSONAGENS[0].nome_padrao, personalizado: false })
            expect(r.inimigos).toEqual([])
        })
    })
})

describe('isolamento entre contas (RF005)', () => {
    test.each([['resumeRun'], ['pauseRun'], ['resetRun'], ['nextTurn']])(
        'RISCO: %s => 403 para run de outra conta e não altera nada', async (fn) => {
            repo.findRunById.mockResolvedValue(runBase({ conta_id: 'outra-conta' }))
            await expect(svc[fn]('run-1', CONTA)).rejects.toMatchObject({ status: 403 })
            expect(repo.updateRunById).not.toHaveBeenCalled()
            expect(repo.findImagensByRun).not.toHaveBeenCalled()
            expect(repo.resetRunData).not.toHaveBeenCalled()
            expect(img.removerImagem).not.toHaveBeenCalled()
        })

    test.each([['resumeRun'], ['pauseRun'], ['resetRun'], ['nextTurn']])('%s: 404 se a run não existe', async (fn) => {
        repo.findRunById.mockResolvedValue(null)
        await expect(svc[fn]('x', CONTA)).rejects.toMatchObject({ status: 404 })
    })

    test.each([['resumeRun'], ['pauseRun'], ['resetRun'], ['nextTurn']])('%s: 401 sem contaId', async (fn) => {
        await expect(svc[fn]('run-1', undefined)).rejects.toMatchObject({ status: 401 })
        expect(repo.findRunById).not.toHaveBeenCalled()
    })

    test('listRuns: 401 sem contaId; filtra pela conta', async () => {
        await expect(svc.listRuns(undefined)).rejects.toMatchObject({ status: 401 })
        repo.findRunsByConta.mockResolvedValue([])
        await svc.listRuns(CONTA)
        expect(repo.findRunsByConta).toHaveBeenCalledWith(CONTA)
    })
})

describe('resumeRun / pauseRun', () => {
    test('reativa run pausada e devolve personagens/inimigos com padrão aplicado', async () => {
        repo.findRunById.mockResolvedValue(runBase({ status: 'pausada' }))
        repo.updateRunById.mockResolvedValue(runBase())
        repo.findPersonagensByRun.mockResolvedValue([pers()])
        repo.findInimigosByRun.mockResolvedValue([ini({ nome: 'Geleia', personalizado: true })])

        const r = await svc.resumeRun('run-1', CONTA)

        expect(repo.updateRunById).toHaveBeenCalledWith('run-1', { status: 'ativa' })
        expect(r.personagens[0].nome).toBe('Guerreiro')
        expect(r.inimigos[0].nome).toBe('Geleia')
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
    const ordem = (fn) => fn.mock.invocationCallOrder[0]

    beforeEach(() => {
        repo.findRunById.mockResolvedValue(runBase())
        repo.findImagensByRun.mockResolvedValue(['/uploads/c/a.png', '/uploads/c/b.png'])
        repo.findPersonagensByRun.mockResolvedValue([pers({ codigo: 'mago', hp: 0, mp: 0 })])
    })

    test('captura imagens -> reseta no banco -> restaura hp/mp -> só então apaga os arquivos', async () => {
        await svc.resetRun('run-1', CONTA)

        expect(repo.resetRunData).toHaveBeenCalledWith('run-1')
        expect(ordem(repo.findImagensByRun)).toBeLessThan(ordem(repo.resetRunData))
        expect(ordem(repo.resetRunData)).toBeLessThan(ordem(repo.updatePersonagemStats))
        expect(ordem(repo.updatePersonagemStats)).toBeLessThan(ordem(img.removerImagem))
    })

    test('hp/mp voltam aos valores do catálogo', async () => {
        await svc.resetRun('run-1', CONTA)
        const b = getPersonagemBase('mago')
        expect(repo.updatePersonagemStats).toHaveBeenCalledWith('p1', { hp: b.hp, mp: b.mp })
    })

    test('todos os arquivos enviados da run são apagados (da conta correta)', async () => {
        await svc.resetRun('run-1', CONTA)
        expect(img.removerImagem).toHaveBeenCalledTimes(2)
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/a.png')
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/b.png')
    })

    test('RISCO: se o reset no banco falhar, NENHUM arquivo é apagado', async () => {
        repo.resetRunData.mockRejectedValue(new Error('db caiu'))
        await expect(svc.resetRun('run-1', CONTA)).rejects.toThrow('db caiu')
        expect(img.removerImagem).not.toHaveBeenCalled()
    })

    test('personagem com codigo removido do catálogo é ignorado sem quebrar', async () => {
        repo.findPersonagensByRun.mockResolvedValue([pers({ codigo: 'sumiu' })])
        await expect(svc.resetRun('run-1', CONTA)).resolves.toBeDefined()
        expect(repo.updatePersonagemStats).not.toHaveBeenCalled()
    })

    test('resposta: sem inimigos e personagens no padrão', async () => {
        const r = await svc.resetRun('run-1', CONTA)
        expect(r.inimigos).toEqual([])
        expect(r.personagens[0]).toMatchObject({ nome: 'Mago' })
    })
})

describe('nextTurn (RF006 + RF004)', () => {
    const personagens = [pers({ id: 'p1' }), pers({ id: 'p2', codigo: 'mago', nome: 'Zé', personalizado: true })]
    const inimigos = [ini()]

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

    test('RISCO: sem combatentes => 400 (evita módulo por zero)', async () => {
        repo.findRunById.mockResolvedValue(runBase())
        repo.findPersonagensByRun.mockResolvedValue([])
        repo.findInimigosByRun.mockResolvedValue([])
        await expect(svc.nextTurn('run-1', CONTA)).rejects.toMatchObject({ status: 400 })
        expect(repo.updateRunById).not.toHaveBeenCalled()
    })

    test('personagens primeiro, depois inimigos, e a ordem dá a volta', async () => {
        const atores = []
        for (const turno of [0, 1, 2, 3, 4]) {
            setup(turno)
            atores.push((await svc.nextTurn('run-1', CONTA)).ator.id)
        }
        expect(atores).toEqual(['p1', 'p2', 'i1', 'p1', 'p2'])
    })

    test('o nome do ator é o exibido (personalizado ou padrão do catálogo)', async () => {
        const nomes = []
        for (const turno of [0, 1, 2]) {
            setup(turno)
            nomes.push((await svc.nextTurn('run-1', CONTA)).ator.nome)
        }
        expect(nomes).toEqual(['Guerreiro', 'Zé', 'Slime'])
    })

    test('incrementa turnoAtual em 1', async () => {
        setup(7)
        const r = await svc.nextTurn('run-1', CONTA)
        expect(repo.updateRunById).toHaveBeenCalledWith('run-1', { turnoAtual: 8 })
        expect(r.turno).toBe(7)
    })

    test('IA é acionada SÓ no turno de inimigo, com o id certo', async () => {
        setup(0)
        expect((await svc.nextTurn('run-1', CONTA)).acao).toBeNull()
        expect(enemy.chooseEnemyAction).not.toHaveBeenCalled()

        setup(2)
        expect((await svc.nextTurn('run-1', CONTA)).acao).toEqual({ tipo: 'skill', skillId: 's1' })
        expect(enemy.chooseEnemyAction).toHaveBeenCalledWith('i1')
    })
})

describe('riscos conhecidos (documentados)', () => {
    test.todo('nextTurn: read-then-write de turnoAtual não é atômico (duas requisições simultâneas pulam/repetem turno)')
    test.todo('ordem de turno depende de uuid aleatório (sem coluna de ordem/criação)')
})