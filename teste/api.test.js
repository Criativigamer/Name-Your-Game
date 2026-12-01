import { jest } from '@jest/globals'
import request from 'supertest'

process.env.NODE_ENV = 'test'

const mk = (names) => Object.fromEntries(names.map((n) => [n, jest.fn()]))
const conta = mk(['insertConta', 'findContaByEmail'])
const run = mk(['insertRun', 'insertPersonagens', 'findRunsByConta', 'findRunById', 'updateRunById',
    'findPersonagensByRun', 'findInimigosByRun', 'resetRunData'])
const enemy = mk(['insertInimigo', 'findInimigoById', 'findInimigoByTipoAndConta', 'findSkillsByInimigo', 'insertSkills'])
const pers = mk(['listPersonagensByRun', 'findPersonagemComConta', 'updatePersonagemById'])
const skill = mk(['findSkillsByPersonagem', 'findSkillsByInimigo', 'findSkillById', 'insertSkill',
    'updateSkillById', 'deleteSkillById', 'findInimigoComConta'])
const upload = mk(['findPersonagemComConta', 'findInimigoComConta', 'updatePersonagemById',
    'insertSkill', 'findSkillById', 'updateSkillById'])

jest.unstable_mockModule('../../repository/conta.repository.js', () => ({ ...conta }))
jest.unstable_mockModule('../../repository/run.repository.js', () => ({ ...run }))
jest.unstable_mockModule('../../repository/enemy.repository.js', () => ({ ...enemy }))
jest.unstable_mockModule('../../repository/personagem.repository.js', () => ({ ...pers }))
jest.unstable_mockModule('../../repository/skill.repository.js', () => ({ ...skill }))
jest.unstable_mockModule('../../repository/uploadNameImage.repository.js', () => ({ ...upload }))

const { default: app } = await import('../../app.js')

const CONTA = 'conta-1'

describe('conta', () => {
    test('POST /conta/createAcc: 400 com body incompleto', async () => {
        const r = await request(app).post('/conta/createAcc').send({ email: 'a@x.com' })
        expect(r.status).toBe(400)
    })

    test('RISCO: 201 e a resposta NÃO contém senha/hash', async () => {
        conta.findContaByEmail.mockResolvedValue(null)
        conta.insertConta.mockImplementation(async (d) => ({ id: '1', userName: d.userName, email: d.email }))
        const r = await request(app).post('/conta/createAcc').send({ userName: 'ana', email: 'a@x.com', senha: 'segredo123' })
        expect(r.status).toBe(201)
        expect(JSON.stringify(r.body)).not.toMatch(/senha|segredo123/)
    })

    test('409 e-mail duplicado', async () => {
        conta.findContaByEmail.mockResolvedValue({ id: '1' })
        const r = await request(app).post('/conta/createAcc').send({ userName: 'ana', email: 'a@x.com', senha: 'segredo123' })
        expect(r.status).toBe(409)
    })

    test('POST /conta: 401 credenciais inválidas', async () => {
        conta.findContaByEmail.mockResolvedValue(null)
        const r = await request(app).post('/conta').send({ email: 'x@x.com', senha: 'qualquer1' })
        expect(r.status).toBe(401)
    })
})

describe('autenticação/isolamento (RF005)', () => {
    test('RISCO: rotas de run sem contaId => 401', async () => {
        expect((await request(app).get('/run')).status).toBe(401)
        expect((await request(app).post('/run')).status).toBe(401)
    })

    test('RISCO: continuar run de outra conta => 403', async () => {
        run.findRunById.mockResolvedValue({ id: 'r1', conta_id: 'outra', status: 'ativa' })
        const r = await request(app).post('/run/r1/continue').send({ contaId: CONTA })
        expect(r.status).toBe(403)
        expect(run.updateRunById).not.toHaveBeenCalled()
    })

    test('RISCO: DELETE de skill alheia => 403 e nada é apagado', async () => {
        skill.findSkillById.mockResolvedValue({ id: 's1', personagem_id: 'p1', inimigo_id: null })
        pers.findPersonagemComConta.mockResolvedValue({ personagem: { id: 'p1' }, conta_id: 'outra' })
        const r = await request(app).delete('/skill/s1').send({ contaId: CONTA })
        expect(r.status).toBe(403)
        expect(skill.deleteSkillById).not.toHaveBeenCalled()
    })

    test('DELETE do dono => 204 sem corpo', async () => {
        skill.findSkillById.mockResolvedValue({ id: 's1', personagem_id: 'p1', inimigo_id: null })
        pers.findPersonagemComConta.mockResolvedValue({ personagem: { id: 'p1' }, conta_id: CONTA })
        const r = await request(app).delete('/skill/s1').send({ contaId: CONTA })
        expect(r.status).toBe(204)
        expect(skill.deleteSkillById).toHaveBeenCalledWith('s1')
    })

    test.todo('contaId vem do body/query (falsificável): trocar por token/sessão e testar que contaId do cliente é ignorado')
})

describe('regras de jogo via HTTP', () => {
    test('POST /run/:id/next-turn em run pausada => 409', async () => {
        run.findRunById.mockResolvedValue({ id: 'r1', conta_id: CONTA, status: 'pausada', turnoAtual: 0 })
        const r = await request(app).post('/run/r1/next-turn').send({ contaId: CONTA })
        expect(r.status).toBe(409)
    })

    test('RISCO (mass assignment): PUT /personagem/:id ignora hp enviado pelo cliente', async () => {
        pers.findPersonagemComConta.mockResolvedValue({
            personagem: { id: 'p1', hp: 10, mp: 5, img_idle: 'a', img_act: 'a', img_down: 'a' }, conta_id: CONTA
        })
        pers.updatePersonagemById.mockImplementation(async (id, d) => ({ id, hp: 10, mp: 5, ...d }))
        const r = await request(app).put('/personagem/p1').send({ contaId: CONTA, nome: 'Novo', hp: 9999 })
        expect(r.status).toBe(200)
        expect(pers.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: 'Novo' })
        expect(r.body.hp).toBe(10)
    })

    test('PATCH /personagem/:id/stats com valor não inteiro => 400', async () => {
        pers.findPersonagemComConta.mockResolvedValue({ personagem: { id: 'p1', hp: 10, mp: 5 }, conta_id: CONTA })
        const r = await request(app).patch('/personagem/p1/stats').send({ contaId: CONTA, hp: '10' })
        expect(r.status).toBe(400)
        expect(pers.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('POST /skill/:id/use sem mp => 409', async () => {
        skill.findSkillById.mockResolvedValue({ id: 's1', nome: 'Fogo', dmg: 5, cost: 10, personagem_id: 'p1', inimigo_id: null })
        pers.findPersonagemComConta.mockResolvedValue({ personagem: { id: 'p1', hp: 10, mp: 1 }, conta_id: CONTA })
        const r = await request(app).post('/skill/s1/use').send({ contaId: CONTA })
        expect(r.status).toBe(409)
    })
})

describe('robustez do servidor', () => {
    test('RISCO: erro inesperado de banco => 500 genérico, sem vazar detalhes', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {})
        run.findRunsByConta.mockRejectedValue(new Error('password authentication failed for user neondb_owner'))
        const r = await request(app).get('/run').query({ contaId: CONTA })
        expect(r.status).toBe(500)
        expect(r.body).toEqual({ erro: 'Erro interno' })
    })

    test('rota inexistente => 404 JSON', async () => {
        const r = await request(app).get('/nao-existe')
        expect(r.status).toBe(404)
        expect(r.body).toEqual({ erro: 'Rota não encontrada' })
    })
})
