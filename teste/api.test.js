import { jest } from '@jest/globals'
import request from 'supertest'
import { mkdtemp, readdir, access, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'segredo-de-teste-super-seguro-32-chars'
const tmp = await mkdtemp(path.join(os.tmpdir(), 'nyg-api-'))
process.env.UPLOAD_DIR = tmp

const mk = (names) => Object.fromEntries(names.map((n) => [n, jest.fn()]))
const conta = mk(['insertConta', 'findContaByEmail'])
const run = mk(['insertRunCompleta', 'findRunsByConta', 'buscarRunPorId', 'buscarRunDaConta', 'updateRunById', 'atualizarTurno', 'findImagensByRun', 'resetRunData'])
const enemy = mk(['insertInimigo', 'findInimigoById', 'findInimigoComConta', 'updateInimigoById', 'atualizarHpInimigo', 'findInimigoByCodigoAndConta', 'buscarInimigosDaRun', 'findSkillsByInimigo', 'insertSkills'])
const pers = mk(['buscarPersonagensDaRun', 'findPersonagemComConta', 'updatePersonagemById', 'atualizarStatus', 'restaurarStatusDaRun'])
const skill = mk(['findSkillsByPersonagem', 'findSkillsByInimigo', 'findSkillById', 'updateSkillById', 'findInimigoComConta', 'buscarSkillsDosDonos', 'buscarSkillDoPersonagem'])

jest.unstable_mockModule('../src/server/repository/conta.repository.js', () => ({ ...conta }))
jest.unstable_mockModule('../src/server/repository/run.repository.js', () => ({ ...run }))
jest.unstable_mockModule('../src/server/repository/enemy.repository.js', () => ({ ...enemy }))
jest.unstable_mockModule('../src/server/repository/personagem.repository.js', () => ({ ...pers }))
jest.unstable_mockModule('../src/server/repository/skill.repository.js', () => ({ ...skill }))

const { gerarToken } = await import('../src/server/utils/token.js')
const { default: app } = await import('../src/server/app.js')

afterAll(() => rm(tmp, { recursive: true, force: true }))

const CONTA = '11111111-1111-4111-8111-111111111111'
const OUTRA = '22222222-2222-4222-8222-222222222222'
const RUN_ID = '33333333-3333-4333-8333-333333333333'
const PERS_ID = '44444444-4444-4444-8444-444444444444'
const SKILL_ID = '55555555-5555-4555-8555-555555555555'
const ENEMY_ID = '66666666-6666-4666-8666-666666666666'

const AUTH = `Bearer ${gerarToken(CONTA)}`
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 7)])
const arquivosDaConta = (id = CONTA) => readdir(path.join(tmp, id)).catch(() => [])

const personagemRow = (over = {}) => ({
    id: PERS_ID, run_id: RUN_ID, codigo: 'mago', nome: null, img_idle: null, img_act: null, img_down: null,
    personalizado: false, ordem: 1, hp: 80, hpMax: 80, mp: 100, mpMax: 100, ...over,
})

beforeEach(() => {
    pers.findPersonagemComConta.mockResolvedValue({ personagem: personagemRow(), conta_id: CONTA })
    pers.updatePersonagemById.mockImplementation(async (id, d) => ({ ...personagemRow(), ...d }))
})

describe('conta (/conta/cadastro e /conta/login)', () => {
    test('POST /conta/cadastro: 400 incompleto; 201 retorna { conta: { nome }, token } sem senha', async () => {
        expect((await request(app).post('/conta/cadastro').send({ email: 'a@x.com' })).status).toBe(400)

        conta.findContaByEmail.mockResolvedValue(null)
        conta.insertConta.mockImplementation(async (d) => ({ id: CONTA, userName: d.userName, email: d.email }))
        const r = await request(app).post('/conta/cadastro').send({ nome: 'Ana', email: 'ana@x.com', senha: 'segredo123' })
        expect(r.status).toBe(201)
        expect(r.body).toEqual({
            conta: { id: CONTA, nome: 'Ana', email: 'ana@x.com' },
            token: expect.any(String),
        })
        expect(JSON.stringify(r.body)).not.toMatch(/senha|segredo123/)
    })

    test('POST /conta/login: 401 para credenciais inválidas', async () => {
        conta.findContaByEmail.mockResolvedValue(null)
        expect((await request(app).post('/conta/login').send({ email: 'x@x.com', senha: 'qualquer1' })).status).toBe(401)
    })
})

describe('autenticação Bearer obrigatória em todas as rotas privadas (RF005)', () => {
    test.each([
        ['GET', '/run'],
        ['POST', '/run'],
        ['GET', `/personagens/${PERS_ID}`],
        ['PATCH', `/personagens/${PERS_ID}`],
        ['GET', `/skills/${SKILL_ID}`],
        ['PATCH', `/skills/${SKILL_ID}`],
        ['GET', '/enemies?tipo=slime'],
        ['POST', '/enemies'],
        ['PATCH', `/enemies/${ENEMY_ID}`],
    ])('RISCO: %s %s sem token => 401', async (metodo, url) => {
        const r = await request(app)[metodo.toLowerCase()](url)
        expect(r.status).toBe(401)
    })

    test('rotas legadas de combate removidas retornam 404 (mesmo autenticado)', async () => {
        expect((await request(app).post(`/run/${RUN_ID}/next-turn`).set('Authorization', AUTH)).status).toBe(404)
        expect((await request(app).post(`/skills/${SKILL_ID}/use`).set('Authorization', AUTH)).status).toBe(404)
        expect((await request(app).post(`/enemies/${ENEMY_ID}/act`).set('Authorization', AUTH)).status).toBe(404)
    })
})

describe('edição de aparência com upload multipart (PATCH /personagens/:id, /skills/:id, /enemies/:id)', () => {
    test('PATCH /personagens/:id grava img_idle em disco e serve com nosniff', async () => {
        const r = await request(app)
            .patch(`/personagens/${PERS_ID}`)
            .set('Authorization', AUTH)
            .field('nome', 'Merlin')
            .attach('img_idle', PNG, { filename: 'x.exe', contentType: 'application/octet-stream' })

        expect(r.status).toBe(200)
        expect(r.body.nome).toBe('Merlin')
        expect(r.body.img_idle).toMatch(new RegExp(`^/uploads/${CONTA}/[0-9a-f-]{36}\\.png$`))
        await access(path.join(tmp, CONTA, path.basename(r.body.img_idle)))

        const estatico = await request(app).get(r.body.img_idle)
        expect(estatico.status).toBe(200)
        expect(estatico.headers['content-type']).toMatch(/image\/png/)
        expect(estatico.headers['x-content-type-options']).toBe('nosniff')
    })

    test('RISCO: personagem de outra conta => 403 e nenhum arquivo é salvo', async () => {
        pers.findPersonagemComConta.mockResolvedValue({ personagem: personagemRow(), conta_id: OUTRA })
        const antes = (await arquivosDaConta()).length
        const r = await request(app)
            .patch(`/personagens/${PERS_ID}`)
            .set('Authorization', AUTH)
            .field('nome', 'Zé')
            .attach('img_idle', PNG, { filename: 'x.png', contentType: 'image/png' })
        expect(r.status).toBe(403)
        expect((await arquivosDaConta()).length).toBe(antes)
    })

    test('RISCO: SVG malicioso => 400 e arquivo acima de 2 MB => 413', async () => {
        const svg = await request(app)
            .patch(`/personagens/${PERS_ID}`)
            .set('Authorization', AUTH)
            .attach('img_idle', Buffer.from('<svg onload="alert(1)"/>'), { filename: 'x.svg', contentType: 'image/svg+xml' })
        expect(svg.status).toBe(400)

        const grande = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)])
        const r413 = await request(app)
            .patch(`/personagens/${PERS_ID}`)
            .set('Authorization', AUTH)
            .attach('img_idle', grande, { filename: 'g.png', contentType: 'image/png' })
        expect(r413.status).toBe(413)
    })

    test('PATCH /skills/:id aceita campo img e ignora mass assignment de dmg', async () => {
        skill.findSkillById.mockResolvedValue({
            id: SKILL_ID, codigo: 'bola_de_fogo', nome: null, img: null, dmg: 25, cost: 15, personagem_id: PERS_ID,
        })
        skill.updateSkillById.mockImplementation(async (id, d) => ({
            id, codigo: 'bola_de_fogo', dmg: 25, cost: 15, ...d,
        }))

        const r = await request(app)
            .patch(`/skills/${SKILL_ID}`)
            .set('Authorization', AUTH)
            .send({ nome: 'Fogão', dmg: 99999 })
        expect(r.status).toBe(200)
        expect(r.body).toMatchObject({ nome: 'Fogão', dmg: 25 })
    })
})

describe('assets estáticos e robustez do servidor', () => {
    test('GET /assets/default/... serve PNGs do catálogo e unknown.png com nosniff', async () => {
        for (const url of [
            '/assets/default/personagens/guerreiro.png',
            '/assets/default/inimigos/slime.png',
            '/assets/default/skills/corte_giratorio.png',
            '/assets/default/unknown.png',
        ]) {
            const r = await request(app).get(url)
            expect(r.status).toBe(200)
            expect(r.headers['content-type']).toMatch(/image\/png/)
            expect(r.headers['x-content-type-options']).toBe('nosniff')
        }
    })

    test('erro inesperado => 500 genérico sem vazar detalhes; x-powered-by desligado', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {})
        run.findRunsByConta.mockRejectedValue(new Error('password authentication failed'))
        const r = await request(app).get('/run').set('Authorization', AUTH)
        expect(r.status).toBe(500)
        expect(r.body).toEqual({ erro: 'Erro interno' })
        expect(r.headers['x-powered-by']).toBeUndefined()
    })
})
