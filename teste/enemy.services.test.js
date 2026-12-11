import { jest } from '@jest/globals'
import { getSkillBase } from '../../catalog/index.js'

const repo = {
    insertInimigo: jest.fn(), findInimigoById: jest.fn(), updateInimigoById: jest.fn(),
    findInimigoByCodigoAndConta: jest.fn(), findSkillsByInimigo: jest.fn(), insertSkills: jest.fn()
}
const runRepo = { findRunById: jest.fn(), findInimigosByRun: jest.fn() }
const img = { salvarImagem: jest.fn(), removerImagem: jest.fn(), copiarImagem: jest.fn() }
jest.unstable_mockModule('../../repository/enemy.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../../repository/run.repository.js', () => ({ ...runRepo }))
jest.unstable_mockModule('../../utils/imagem.js', () => ({ ...img }))

const svc = await import('../../services/enemy.services.js')

const CONTA = 'conta-1'
const RUN = { id: 'run-1', conta_id: CONTA }
const arquivo = { buffer: Buffer.from('png') }

beforeEach(() => {
    runRepo.findRunById.mockResolvedValue(RUN)
    repo.insertInimigo.mockImplementation(async (d) => ({ id: 'novo', ...d }))
    repo.insertSkills.mockImplementation(async (l) => l.map((s, i) => ({ id: `s${i}`, ...s })))
    repo.findSkillsByInimigo.mockResolvedValue([])
    img.copiarImagem.mockImplementation(async (c, u) => (u ? u.replace('.png', '-copia.png') : null))
    img.salvarImagem.mockResolvedValue('/uploads/c/nova.png')
})

describe('registerEnemy (UC003): encontro com inimigo FIXO do catálogo', () => {
    test('400 sem runId/codigo; 401 sem conta; 404 run; 403 run alheia', async () => {
        await expect(svc.registerEnemy({ contaId: CONTA, codigo: 'slime' })).rejects.toMatchObject({ status: 400 })
        await expect(svc.registerEnemy({ contaId: CONTA, runId: 'run-1' })).rejects.toMatchObject({ status: 400 })
        await expect(svc.registerEnemy(undefined)).rejects.toMatchObject({ status: 400 })
        await expect(svc.registerEnemy({ runId: 'run-1', codigo: 'slime' })).rejects.toMatchObject({ status: 401 })

        runRepo.findRunById.mockResolvedValue(null)
        await expect(svc.registerEnemy({ contaId: CONTA, runId: 'x', codigo: 'slime' })).rejects.toMatchObject({ status: 404 })

        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'slime' })).rejects.toMatchObject({ status: 403 })
        expect(repo.insertInimigo).not.toHaveBeenCalled()
    })

    test('RISCO: tipo fora do catálogo => 404 (jogador não inventa inimigos)', async () => {
        await expect(svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'dragao-ancestral' }))
            .rejects.toMatchObject({ status: 404 })
        expect(repo.insertInimigo).not.toHaveBeenCalled()
        expect(repo.insertSkills).not.toHaveBeenCalled()
    })

    test('primeiro encontro: nasce no padrão, personalizado=false (front abre o pop-up)', async () => {
        repo.findInimigoByCodigoAndConta.mockResolvedValue(null)
        const r = await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'goblin' })

        expect(repo.insertInimigo).toHaveBeenCalledWith({
            run_id: 'run-1', codigo: 'goblin', nome: null, img: null, personalizado: false
        })
        expect(r.inimigo).toMatchObject({ nome: 'Goblin', img: '/assets/default/inimigos/goblin.png', personalizado: false })
        expect(r.reutilizado).toBe(false)
        expect(img.copiarImagem).not.toHaveBeenCalled()
    })

    test('skills são as do catálogo, do dono correto, com stats FIXOS', async () => {
        repo.findInimigoByCodigoAndConta.mockResolvedValue(null)
        await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'goblin' })

        const linhas = repo.insertSkills.mock.calls[0][0]
        expect(linhas.map((l) => l.codigo)).toEqual(['facada', 'grito'])
        linhas.forEach((l) => {
            expect(l.inimigo_id).toBe('novo')
            expect(l).not.toHaveProperty('personagem_id') // respeita o CHECK de um único dono
            expect(l).toMatchObject({ dmg: getSkillBase(l.codigo).dmg, cost: getSkillBase(l.codigo).cost, personalizado: false })
        })
    })

    test('RISCO: stats/nome extras enviados pelo cliente não têm efeito', async () => {
        repo.findInimigoByCodigoAndConta.mockResolvedValue(null)
        await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'slime', nome: 'Boss', hp: 1, dmg: 99999, img: 'http://evil/x.png' })
        expect(repo.insertInimigo).toHaveBeenCalledWith({
            run_id: 'run-1', codigo: 'slime', nome: null, img: null, personalizado: false
        })
        expect(repo.insertSkills.mock.calls[0][0][0].dmg).toBe(getSkillBase('gosma').dmg)
    })

    describe('tipo repetido (RF003)', () => {
        const modelo = { id: 'old', codigo: 'goblin', nome: 'Gobbo', img: '/uploads/c/a.png', personalizado: true }

        beforeEach(() => {
            repo.findInimigoByCodigoAndConta.mockResolvedValue(modelo)
            repo.findSkillsByInimigo.mockResolvedValue([
                { codigo: 'facada', nome: 'Cortezinho', img: '/uploads/c/s.png', personalizado: true }
            ])
        })

        test('busca o modelo restrito à CONTA (uploads não vazam entre contas)', async () => {
            await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'goblin' })
            expect(repo.findInimigoByCodigoAndConta).toHaveBeenCalledWith(CONTA, 'goblin')
        })

        test('copia nome e imagem e já nasce personalizado (sem novo pop-up)', async () => {
            const r = await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'goblin' })
            expect(repo.insertInimigo).toHaveBeenCalledWith({
                run_id: 'run-1', codigo: 'goblin', nome: 'Gobbo', img: '/uploads/c/a-copia.png', personalizado: true
            })
            expect(r).toMatchObject({ reutilizado: true, inimigo: { nome: 'Gobbo', personalizado: true } })
        })

        test('RISCO: arquivos são DUPLICADOS (apagar um inimigo não quebra o outro)', async () => {
            await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'goblin' })
            expect(img.copiarImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/a.png')
            expect(img.copiarImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/s.png')
        })

        test('skills: a personalizada é copiada; as demais ficam no padrão; stats seguem o catálogo', async () => {
            await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'goblin' })
            const [facada, grito] = repo.insertSkills.mock.calls[0][0]
            expect(facada).toMatchObject({
                codigo: 'facada', nome: 'Cortezinho', img: '/uploads/c/s-copia.png', personalizado: true,
                dmg: getSkillBase('facada').dmg
            })
            expect(grito).toMatchObject({ codigo: 'grito', nome: null, img: null, personalizado: false })
        })

        test('modelo sem imagem própria: copiarImagem devolve null e segue no padrão', async () => {
            repo.findInimigoByCodigoAndConta.mockResolvedValue({ ...modelo, img: null })
            await svc.registerEnemy({ contaId: CONTA, runId: 'run-1', codigo: 'goblin' })
            expect(repo.insertInimigo).toHaveBeenCalledWith(expect.objectContaining({ img: null, nome: 'Gobbo' }))
        })
    })
})

describe('listEnemies / updateAparencia / actEnemy', () => {
    test('listEnemies: 403 em run alheia; lista com padrão aplicado', async () => {
        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.listEnemies('run-1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(runRepo.findInimigosByRun).not.toHaveBeenCalled()

        runRepo.findRunById.mockResolvedValue(RUN)
        runRepo.findInimigosByRun.mockResolvedValue([{ id: 'i1', codigo: 'slime', nome: null, img: null }])
        expect((await svc.listEnemies('run-1', CONTA))[0].nome).toBe('Slime')
    })

    describe('updateAparencia (pop-up do inimigo)', () => {
        beforeEach(() => {
            repo.findInimigoById.mockResolvedValue({ id: 'i1', run_id: 'run-1', codigo: 'slime', nome: null, img: null, personalizado: false })
            repo.updateInimigoById.mockImplementation(async (id, d) => ({ id, run_id: 'run-1', codigo: 'slime', ...d }))
        })

        test('404 inexistente; 403 de outra conta (nada salvo em disco)', async () => {
            repo.findInimigoById.mockResolvedValue(null)
            await expect(svc.updateAparencia('x', CONTA, {}, undefined)).rejects.toMatchObject({ status: 404 })

            repo.findInimigoById.mockResolvedValue({ id: 'i1', run_id: 'run-1' })
            runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
            await expect(svc.updateAparencia('i1', CONTA, { nome: 'x' }, arquivo)).rejects.toMatchObject({ status: 403 })
            expect(img.salvarImagem).not.toHaveBeenCalled()
            expect(repo.updateInimigoById).not.toHaveBeenCalled()
        })

        test('vazio => padrão; com dados => grava; extras ignorados', async () => {
            const r = await svc.updateAparencia('i1', CONTA, { nome: '', codigo: 'dragao', run_id: 'x' }, undefined)
            expect(repo.updateInimigoById).toHaveBeenCalledWith('i1', { nome: null, img: null, personalizado: true })
            expect(r).toMatchObject({ nome: 'Slime', personalizado: true })

            await svc.updateAparencia('i1', CONTA, { nome: 'Geleia' }, arquivo)
            expect(repo.updateInimigoById).toHaveBeenLastCalledWith('i1', { nome: 'Geleia', img: '/uploads/c/nova.png', personalizado: true })
        })
    })

    test('actEnemy: 404, 403 (IA não executa) e sucesso', async () => {
        repo.findInimigoById.mockResolvedValue(null)
        await expect(svc.actEnemy('x', CONTA)).rejects.toMatchObject({ status: 404 })

        repo.findInimigoById.mockResolvedValue({ id: 'i1', run_id: 'run-1' })
        runRepo.findRunById.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.actEnemy('i1', CONTA)).rejects.toMatchObject({ status: 403 })
        expect(repo.findSkillsByInimigo).not.toHaveBeenCalled()

        runRepo.findRunById.mockResolvedValue(RUN)
        expect(await svc.actEnemy('i1', CONTA)).toEqual({ tipo: 'passar' })
    })
})

describe('chooseEnemyAction (RF004)', () => {
    test('sem skills => passa o turno', async () => {
        expect(await svc.chooseEnemyAction('i1')).toEqual({ tipo: 'passar' })
    })

    test('sorteia só entre as skills do inimigo e informa o nome já com padrão aplicado', async () => {
        repo.findSkillsByInimigo.mockResolvedValue([
            { id: 'a', codigo: 'gosma', nome: null, dmg: 6 },
            { id: 'b', codigo: 'facada', nome: 'Meu Corte', dmg: 8 }
        ])
        jest.spyOn(Math, 'random').mockReturnValue(0)
        expect(await svc.chooseEnemyAction('i1')).toEqual({ tipo: 'skill', skillId: 'a', nome: 'Gosma', dmg: 6 })

        Math.random.mockReturnValue(0.999999)
        expect(await svc.chooseEnemyAction('i1')).toEqual({ tipo: 'skill', skillId: 'b', nome: 'Meu Corte', dmg: 8 })
    })
})