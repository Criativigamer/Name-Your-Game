import { jest } from '@jest/globals'

const repo = {
    insertInimigo: jest.fn(),
    findInimigoComConta: jest.fn(),
    updateInimigoById: jest.fn(),
    findInimigoByCodigoAndConta: jest.fn(),
    buscarInimigosDaRun: jest.fn(),
    findSkillsByInimigo: jest.fn(),
    insertSkills: jest.fn(),
}
const runRepo = { buscarRunPorId: jest.fn() }
const img = { salvarImagem: jest.fn(), removerImagem: jest.fn(), copiarImagem: jest.fn() }

jest.unstable_mockModule('../src/server/repository/enemy.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../src/server/repository/run.repository.js', () => ({ ...runRepo }))
jest.unstable_mockModule('../src/server/utils/imagem.js', () => ({ ...img }))

const svc = await import('../src/server/services/enemy.services.js')

const CONTA = '11111111-1111-4111-8111-111111111111'
const RUN = { id: 'run-1', conta_id: CONTA }
const arquivo = { buffer: Buffer.from('png') }

beforeEach(() => {
    runRepo.buscarRunPorId.mockResolvedValue(RUN)
    repo.buscarInimigosDaRun.mockResolvedValue([])
    repo.findInimigoByCodigoAndConta.mockResolvedValue(null)
    repo.findSkillsByInimigo.mockResolvedValue([])
    repo.insertInimigo.mockImplementation(async (d) => ({ id: 'novo', ...d }))
    repo.updateInimigoById.mockImplementation(async (id, d) => ({ id, run_id: 'run-1', codigo: 'slime', hp: 50, hpMax: 50, ordem: 0, ...d }))
    repo.insertSkills.mockImplementation(async (l) => l.map((s, i) => ({ id: `s${i}`, ...s })))
    img.copiarImagem.mockImplementation(async (c, u) => (u ? u.replace('.png', '-copia.png') : null))
    img.salvarImagem.mockResolvedValue('/uploads/c/nova.png')
})

describe('buscarPorTipo (RF003)', () => {
    test('retorna 404 se a conta nunca personalizou aquele tipo', async () => {
        await expect(svc.buscarPorTipo('slime', CONTA)).rejects.toMatchObject({ status: 404 })
    })

    test('retorna template serializado quando encontrado na conta', async () => {
        repo.findInimigoByCodigoAndConta.mockResolvedValue({
            id: 'old', codigo: 'slime', nome: 'Geleia', img_idle: '/uploads/c/a.png', img_act: null,
            personalizado: true, hp: 50, hpMax: 50, ordem: 0,
        })
        const r = await svc.buscarPorTipo('SLIME', CONTA)
        expect(repo.findInimigoByCodigoAndConta).toHaveBeenCalledWith(CONTA, 'slime')
        expect(r).toMatchObject({ nome: 'Geleia', tipo: 'slime', img_idle: '/uploads/c/a.png', img_act: '/uploads/c/a.png' })
    })
})

describe('registerEnemy (UC003 / RF003 — template + atualização do ativo)', () => {
    test('atualiza o inimigo ativo quando o tipo já existe na run', async () => {
        repo.buscarInimigosDaRun.mockResolvedValue([
            { id: 'i1', run_id: 'run-1', codigo: 'slime', nome: null, img_idle: null, img_act: null, hp: 50, hpMax: 50, ordem: 0 },
        ])
        const r = await svc.registerEnemy({
            contaId: CONTA,
            body: { run_id: 'run-1', tipo: 'slime', nome: 'Geleia Rei' },
            files: { img_idle: [arquivo] },
        })
        expect(repo.updateInimigoById).toHaveBeenCalledWith('i1', {
            nome: 'Geleia Rei',
            img_idle: '/uploads/c/nova.png',
            img_act: null,
            personalizado: true,
        })
        expect(r.atualizadoAtivo).toBe(true)
        expect(r.inimigo.nome).toBe('Geleia Rei')
    })

    test('cria novo inimigo reutilizando imagens do template da conta (RF003) quando não envia novos arquivos', async () => {
        repo.findInimigoByCodigoAndConta.mockResolvedValue({
            id: 'old', codigo: 'goblin', nome: 'Gobbo', img_idle: '/uploads/c/g.png', img_act: '/uploads/c/ga.png', personalizado: true,
        })
        const r = await svc.registerEnemy({
            contaId: CONTA,
            body: { run_id: 'run-1', tipo: 'goblin' },
            files: {},
        })
        expect(img.copiarImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/g.png')
        expect(img.copiarImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/ga.png')
        expect(repo.insertInimigo).toHaveBeenCalledWith(expect.objectContaining({
            codigo: 'goblin',
            nome: 'Gobbo',
            img_idle: '/uploads/c/g-copia.png',
            img_act: '/uploads/c/ga-copia.png',
            ordem: 1,
            hp: 75,
            hpMax: 75,
            personalizado: true,
        }))
        expect(r.reutilizado).toBe(true)
    })

    test('RISCO: 403 para run de outra conta', async () => {
        runRepo.buscarRunPorId.mockResolvedValue({ id: 'run-1', conta_id: 'outra' })
        await expect(svc.registerEnemy({ contaId: CONTA, body: { run_id: 'run-1', tipo: 'slime' } }))
            .rejects.toMatchObject({ status: 403 })
        expect(repo.insertInimigo).not.toHaveBeenCalled()
    })
})

describe('updateAparencia (edição direta na batalha)', () => {
    test('atualiza nome preservando imagens já salvas', async () => {
        repo.findInimigoComConta.mockResolvedValue({
            conta_id: CONTA,
            inimigo: { id: 'i1', run_id: 'run-1', codigo: 'slime', nome: null, img_idle: '/uploads/c/old.png', img_act: null, hp: 50, hpMax: 50, ordem: 0 },
        })
        const r = await svc.updateAparencia('i1', CONTA, { nome: 'Pudim' }, {})
        expect(repo.updateInimigoById).toHaveBeenCalledWith('i1', {
            nome: 'Pudim',
            img_idle: '/uploads/c/old.png',
            img_act: null,
            personalizado: true,
        })
        expect(img.removerImagem).not.toHaveBeenCalled()
        expect(r.nome).toBe('Pudim')
    })
})
