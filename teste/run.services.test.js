import { jest } from '@jest/globals'
import { PERSONAGENS, INIMIGOS } from '../src/server/catalog/index.js'

const txMock = {}
const dbMock = { transaction: jest.fn((fn) => fn(txMock)) }

const runRepo = {
    insertRunCompleta: jest.fn(),
    findRunsByConta: jest.fn(),
    buscarRunPorId: jest.fn(),
    buscarRunDaConta: jest.fn(),
    updateRunById: jest.fn(),
    atualizarTurno: jest.fn(),
    findImagensByRun: jest.fn(),
    resetRunData: jest.fn(),
}
const persRepo = {
    buscarPersonagensDaRun: jest.fn(),
    atualizarStatus: jest.fn(),
    restaurarStatusDaRun: jest.fn(),
}
const enemyRepo = {
    findInimigoByCodigoAndConta: jest.fn(),
    findSkillsByInimigo: jest.fn(),
    buscarInimigosDaRun: jest.fn(),
    atualizarHpInimigo: jest.fn(),
    insertInimigo: jest.fn(),
    insertSkills: jest.fn(),
}
const skillRepo = {
    buscarSkillsDosDonos: jest.fn(),
    buscarSkillDoPersonagem: jest.fn(),
}
const img = { salvarImagem: jest.fn(), removerImagem: jest.fn(), copiarImagem: jest.fn() }

jest.unstable_mockModule('../src/database/db.js', () => ({ db: dbMock, pool: null }))
jest.unstable_mockModule('../src/server/repository/run.repository.js', () => ({ ...runRepo }))
jest.unstable_mockModule('../src/server/repository/personagem.repository.js', () => ({ ...persRepo }))
jest.unstable_mockModule('../src/server/repository/enemy.repository.js', () => ({ ...enemyRepo }))
jest.unstable_mockModule('../src/server/repository/skill.repository.js', () => ({ ...skillRepo }))
jest.unstable_mockModule('../src/server/utils/imagem.js', () => ({ ...img }))

const svc = await import('../src/server/services/run.services.js')

const CONTA = '11111111-1111-4111-8111-111111111111'
const runRow = (over = {}) => ({ id: 'run-1', conta_id: CONTA, status: 'ativa', iniciadaEM: '2026-12-16', turnoAtual: 0, ...over })
const persRow = (over = {}) => ({
    id: 'p1', run_id: 'run-1', codigo: 'guerreiro', nome: null, img_idle: null, img_act: null, img_down: null,
    personalizado: false, ordem: 0, hp: 120, hpMax: 120, mp: 30, mpMax: 30, ...over,
})
const iniRow = (over = {}) => ({
    id: 'i1', run_id: 'run-1', codigo: 'slime', nome: null, img_idle: null, img_act: null,
    personalizado: false, ordem: 0, hp: 50, hpMax: 50, ...over,
})
const skillRow = (over = {}) => ({
    id: 's1', codigo: 'golpe_forte', nome: null, img: null, personalizado: false,
    dmg: 15, cost: 5, descricao: 'Um golpe pesado.', personagem_id: 'p1', inimigo_id: null, ordem: 0, ...over,
})

beforeEach(() => {
    enemyRepo.findInimigoByCodigoAndConta.mockResolvedValue(null)
    enemyRepo.findSkillsByInimigo.mockResolvedValue([])
    runRepo.buscarRunPorId.mockResolvedValue(runRow())
    persRepo.buscarPersonagensDaRun.mockResolvedValue([persRow()])
    enemyRepo.buscarInimigosDaRun.mockResolvedValue([iniRow()])
    skillRepo.buscarSkillsDosDonos.mockResolvedValue([skillRow()])
})

describe('createRun e listRuns', () => {
    test('createRun cria 3 personagens com ordem 0..2, 3 skills cada e onda 0 (slime)', async () => {
        runRepo.insertRunCompleta.mockResolvedValue(runRow())
        const res = await svc.createRun(CONTA)

        const payload = runRepo.insertRunCompleta.mock.calls[0][0]
        expect(payload.personagens).toHaveLength(PERSONAGENS.length)
        expect(payload.personagens.map((p) => p.ordem)).toEqual([0, 1, 2])
        expect(payload.inimigos).toHaveLength(1)
        expect(payload.inimigos[0]).toMatchObject({ codigo: 'slime', ordem: 0, hp: INIMIGOS[0].hp, hpMax: INIMIGOS[0].hp })
        expect(payload.skills.filter((s) => s.personagem_id)).toHaveLength(9)
        expect(res.iniciadaEm).toBe('2026-12-16')
    })

    test('listRuns devolve iniciadaEm padronizado', async () => {
        runRepo.findRunsByConta.mockResolvedValue([runRow()])
        const lista = await svc.listRuns(CONTA)
        expect(lista).toEqual([{ id: 'run-1', status: 'ativa', iniciadaEm: '2026-12-16', turnoAtual: 0 }])
    })
})

describe('resumeRun, pauseRun e resetRun', () => {
    test('resumeRun reativa run pausada e valida 403 para outra conta', async () => {
        runRepo.buscarRunPorId.mockResolvedValue(runRow({ conta_id: 'outra' }))
        await expect(svc.resumeRun('run-1', CONTA)).rejects.toMatchObject({ status: 403 })

        runRepo.buscarRunPorId.mockResolvedValue(runRow({ status: 'pausada' }))
        await svc.resumeRun('run-1', CONTA)
        expect(runRepo.updateRunById).toHaveBeenCalledWith('run-1', { status: 'ativa' })
    })

    test('pauseRun grava status pausada', async () => {
        await svc.pauseRun('run-1', CONTA)
        expect(runRepo.updateRunById).toHaveBeenCalledWith('run-1', { status: 'pausada' })
    })

    test('resetRun captura imagens -> reseta banco -> só então apaga arquivos do disco', async () => {
        runRepo.findImagensByRun.mockResolvedValue(['/uploads/c/a.png', '/uploads/c/b.png'])
        await svc.resetRun('run-1', CONTA)

        expect(runRepo.resetRunData).toHaveBeenCalledWith('run-1', expect.objectContaining({
            inimigoInicial: expect.objectContaining({ codigo: 'slime', ordem: 0, personalizado: false }),
        }))
        expect(img.removerImagem).toHaveBeenCalledTimes(2)
        expect(runRepo.resetRunData.mock.invocationCallOrder[0]).toBeLessThan(img.removerImagem.mock.invocationCallOrder[0])
    })

    test('RISCO: se resetRunData falhar, NENHUM arquivo é apagado', async () => {
        runRepo.findImagensByRun.mockResolvedValue(['/uploads/c/a.png'])
        runRepo.resetRunData.mockRejectedValue(new Error('db caiu'))
        await expect(svc.resetRun('run-1', CONTA)).rejects.toThrow('db caiu')
        expect(img.removerImagem).not.toHaveBeenCalled()
    })
})

describe('jogarTurno (dano ao inimigo, ondas e vitória)', () => {
    test('causa dano ao inimigo e contra-ataca quando inimigo sobrevive', async () => {
        runRepo.buscarRunDaConta.mockResolvedValue(runRow())
        skillRepo.buscarSkillDoPersonagem.mockResolvedValue(skillRow({ dmg: 20, cost: 5 }))
        skillRepo.buscarSkillsDosDonos
            .mockResolvedValueOnce([skillRow({ id: 'si1', codigo: 'gosma', dmg: 6, cost: 0, personagem_id: null, inimigo_id: 'i1' })])
            .mockResolvedValueOnce([skillRow()])

        const { eventos } = await svc.jogarTurno(CONTA, 'run-1', { personagemId: 'p1', skillId: 's1' })

        expect(enemyRepo.atualizarHpInimigo).toHaveBeenCalledWith('i1', 30, txMock)
        expect(eventos).toHaveLength(2)
        expect(eventos[0]).toMatchObject({ lado: 'personagem', dano: 20 })
        expect(eventos[1]).toMatchObject({ lado: 'inimigo', dano: 6 })
        expect(runRepo.atualizarTurno).toHaveBeenCalledWith('run-1', 2, txMock)
    })

    test('derrotar inimigo da onda 0 gera onda 1 (goblin) SEM contra-ataque do morto', async () => {
        runRepo.buscarRunDaConta.mockResolvedValue(runRow())
        enemyRepo.buscarInimigosDaRun.mockResolvedValue([iniRow({ hp: 15, hpMax: 50, ordem: 0 })])
        skillRepo.buscarSkillDoPersonagem.mockResolvedValue(skillRow({ dmg: 25, cost: 5 }))

        const { eventos } = await svc.jogarTurno(CONTA, 'run-1', { personagemId: 'p1', skillId: 's1' })

        expect(enemyRepo.atualizarHpInimigo).toHaveBeenCalledWith('i1', 0, txMock)
        expect(eventos).toHaveLength(1)
        expect(eventos[0]).toMatchObject({ lado: 'personagem', dano: 15 })
        expect(enemyRepo.insertInimigo).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'goblin', ordem: 1, hp: 75 }), txMock)
    })

    test('derrotar inimigo da última onda (ordem 2) finaliza com resultado=vitoria', async () => {
        const ondasFinais = [
            iniRow({ id: 'i1', codigo: 'slime', ordem: 0, hp: 0, hpMax: 50 }),
            iniRow({ id: 'i2', codigo: 'goblin', ordem: 1, hp: 0, hpMax: 75 }),
            iniRow({ id: 'i3', codigo: 'esqueleto', ordem: 2, hp: 10, hpMax: 100 }),
        ]
        runRepo.buscarRunDaConta.mockResolvedValue(runRow())
        enemyRepo.buscarInimigosDaRun
            .mockResolvedValueOnce(ondasFinais)
            .mockResolvedValueOnce(ondasFinais.map((i) => ({ ...i, hp: 0 })))
        skillRepo.buscarSkillDoPersonagem.mockResolvedValue(skillRow({ dmg: 25, cost: 5 }))

        const { run, eventos } = await svc.jogarTurno(CONTA, 'run-1', { personagemId: 'p1', skillId: 's1' })

        expect(eventos).toHaveLength(1)
        expect(enemyRepo.insertInimigo).not.toHaveBeenCalled()
        expect(run.resultado).toBe('vitoria')
    })
})
