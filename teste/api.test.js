import { jest } from '@jest/globals'
import request from 'supertest'
import { mkdtemp, readdir, access, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

process.env.NODE_ENV = 'test'
const tmp = await mkdtemp(path.join(os.tmpdir(), 'nyg-api-'))
process.env.UPLOAD_DIR = tmp          // imagens reais vão para um diretório temporário

const mk = (names) => Object.fromEntries(names.map((n) => [n, jest.fn()]))
const conta = mk(['insertConta', 'findContaByEmail'])
const run = mk(['insertRun', 'insertPersonagens', 'insertSkills', 'findRunsByConta', 'findRunById', 'updateRunById',
    'findPersonagensByRun', 'findInimigosByRun', 'findImagensByRun', 'resetRunData', 'updatePersonagemStats'])
const enemy = mk(['insertInimigo', 'findInimigoById', 'updateInimigoById', 'findInimigoByCodigoAndConta',
    'findSkillsByInimigo', 'insertSkills'])
const pers = mk(['listPersonagensByRun', 'findPersonagemComConta', 'updatePersonagemById'])
const skill = mk(['findSkillsByPersonagem', 'findSkillsByInimigo', 'findSkillById', 'updateSkillById', 'findInimigoComConta'])

jest.unstable_mockModule('../../repository/conta.repository.js', () => ({ ...conta }))
jest.unstable_mockModule('../../repository/run.repository.js', () => ({ ...run }))
jest.unstable_mockModule('../../repository/enemy.repository.js', () => ({ ...enemy }))
jest.unstable_mockModule('../../repository/personagem.repository.js', () => ({ ...pers }))
jest.unstable_mockModule('../../repository/skill.repository.js', () => ({ ...skill }))

const { default: app } = await import('../../app.js')

afterAll(() => rm(tmp, { recursive: true, force: true }))

const CONTA = '11111111-1111-4111-8111-111111111111'
const OUTRA = '22222222-2222-4222-8222-222222222222'
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 7)])
const personagemRow = (over = {}) => ({
    id: 'p1', run_id: 'r1', codigo: 'mago', nome: null, img: null, personalizado: false, hp: 10, mp: 5, ...over
})
const arquivosDaConta = (id = CONTA) => readdir(path.join(tmp, id)).catch(() => [])

beforeEach(() => {
    pers.findPersonagemComConta.mockResolvedValue({ personagem: personagemRow(), conta_id: CONTA })
    pers.updatePersonagemById.mockImplementation(async (id, d) => ({ ...personagemRow(), ...d }))
})

describe('conta', () => {
    test('POST /conta/createAcc: 400 com body incompleto', async () => {
        expect((await request(app).post('/conta/createAcc').send({ email: 'a@x.com' })).status).toBe(400)
    })

    test('RISCO: 201 e a resposta NÃO contém senha/hash', async () => {
        conta.findContaByEmail.mockResolvedValue(null)
        conta.insertConta.mockImplementation(async (d) => ({ id: '1', userName: d.userName, email: d.email }))
        const r = await request(app).post('/conta/createAcc').send({ userName: 'ana', email: 'a@x.com', senha: 'segredo123' })
        expect(r.status).toBe(201)
        expect(JSON.stringify(r.body)).not.toMatch(/senha|segredo123/)
    })

    test('409 e-mail duplicado; 401 credenciais inválidas', async () => {
        conta.findContaByEmail.mockResolvedValue({ id: '1' })
        expect((await request(app).post('/conta/createAcc').send({ userName: 'a', email: 'a@x.com', senha: 'segredo123' })).status).toBe(409)
        conta.findContaByEmail.mockResolvedValue(null)
        expect((await request(app).post('/conta').send({ email: 'x@x.com', senha: 'qualquer1' })).status).toBe(401)
    })
})

describe('superfície da API: nada de dados fixos editáveis pelo cliente', () => {
    test.each([
        ['PUT', '/personagem/p1'],
        ['PATCH', '/personagem/p1/stats'],
        ['POST', '/skill'],
        ['PUT', '/skill/s1'],
        ['DELETE', '/skill/s1'],
        ['PUT', '/upload/personagem/p1'],
        ['POST', '/upload/skill']
    ])('RISCO: %s %s não existe mais (404)', async (metodo, url) => {
        const r = await request(app)[metodo.toLowerCase()](url).send({ contaId: CONTA, hp: 9999, dmg: 9999 })
        expect(r.status).toBe(404)
        expect(pers.updatePersonagemById).not.toHaveBeenCalled()
    })
})

describe('isolamento (RF005)', () => {
    test('RISCO: rotas de run sem contaId => 401', async () => {
        expect((await request(app).get('/run')).status).toBe(401)
        expect((await request(app).post('/run')).status).toBe(401)
    })

    test('RISCO: continuar run de outra conta => 403', async () => {
        run.findRunById.mockResolvedValue({ id: 'r1', conta_id: OUTRA, status: 'ativa' })
        const r = await request(app).post('/run/r1/continue').send({ contaId: CONTA })
        expect(r.status).toBe(403)
        expect(run.updateRunById).not.toHaveBeenCalled()
    })

    test('RISCO: pop-up de personagem alheio => 403 e NENHUM arquivo é gravado em disco', async () => {
        pers.findPersonagemComConta.mockResolvedValue({ personagem: personagemRow(), conta_id: OUTRA })
        const antes = (await arquivosDaConta()).length
        const r = await request(app).put('/personagem/p1/aparencia')
            .field('contaId', CONTA).field('nome', 'Zé').attach('imagem', PNG, { filename: 'x.png', contentType: 'image/png' })
        expect(r.status).toBe(403)
        expect((await arquivosDaConta()).length).toBe(antes)
        expect(pers.updatePersonagemById).not.toHaveBeenCalled()
    })

    test.todo('contaId vem do body/query (falsificável): trocar por token/sessão e testar que contaId do cliente é ignorado')
})

describe('pop-up de nome + imagem', () => {
    test('"Pular": JSON vazio grava padrão e marca personalizado', async () => {
        const r = await request(app).put('/personagem/p1/aparencia').send({ contaId: CONTA })
        expect(r.status).toBe(200)
        expect(pers.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: null, img: null, personalizado: true })
        expect(r.body).toMatchObject({ nome: 'Mago', personalizado: true })
    })

    test('só nome via JSON', async () => {
        const r = await request(app).put('/personagem/p1/aparencia').send({ contaId: CONTA, nome: '  Zé  ' })
        expect(r.status).toBe(200)
        expect(pers.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: 'Zé', img: null, personalizado: true })
    })

    test('RISCO (mass assignment): hp, codigo e run_id no body são ignorados', async () => {
        const r = await request(app).put('/personagem/p1/aparencia')
            .send({ contaId: CONTA, nome: 'Zé', hp: 9999, codigo: 'x', run_id: 'y' })
        expect(r.status).toBe(200)
        expect(pers.updatePersonagemById).toHaveBeenCalledWith('p1', { nome: 'Zé', img: null, personalizado: true })
        expect(r.body.hp).toBe(10)
    })

    test('multipart com PNG: grava arquivo, devolve URL e a imagem é servida com nosniff', async () => {
        const r = await request(app).put('/personagem/p1/aparencia')
            .field('contaId', CONTA).field('nome', 'Zé')
            .attach('imagem', PNG, { filename: 'qualquer-nome.exe', contentType: 'application/octet-stream' })

        expect(r.status).toBe(200)
        expect(r.body.img).toMatch(new RegExp(`^/uploads/${CONTA}/[0-9a-f-]{36}\\.png$`))   // nome e extensão do servidor
        await access(path.join(tmp, CONTA, path.basename(r.body.img)))

        const estatico = await request(app).get(r.body.img)
        expect(estatico.status).toBe(200)
        expect(estatico.headers['content-type']).toMatch(/image\/png/)
        expect(estatico.headers['x-content-type-options']).toBe('nosniff')
    })

    test.each([
        ['texto disfarçado de .png', Buffer.from('nao sou imagem'), 'a.png', 'image/png'],
        ['SVG com script', Buffer.from('<svg onload="alert(1)"/>'), 'a.svg', 'image/svg+xml']
    ])('RISCO: %s => 400 e nada é gravado', async (_, buf, filename, contentType) => {
        const antes = (await arquivosDaConta()).length
        const r = await request(app).put('/personagem/p1/aparencia')
            .field('contaId', CONTA).attach('imagem', buf, { filename, contentType })
        expect(r.status).toBe(400)
        expect(pers.updatePersonagemById).not.toHaveBeenCalled()
        expect((await arquivosDaConta()).length).toBe(antes)
    })

    test('RISCO: arquivo acima de 2 MB => 413', async () => {
        const grande = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)])
        const r = await request(app).put('/personagem/p1/aparencia')
            .field('contaId', CONTA).attach('imagem', grande, { filename: 'g.png', contentType: 'image/png' })
        expect(r.status).toBe(413)
        expect(pers.updatePersonagemById).not.toHaveBeenCalled()
    })

    test('RISCO: nome acima do limite => 400 sem gravar o arquivo', async () => {
        const antes = (await arquivosDaConta()).length
        const r = await request(app).put('/personagem/p1/aparencia')
            .field('contaId', CONTA).field('nome', 'a'.repeat(200))
            .attach('imagem', PNG, { filename: 'x.png', contentType: 'image/png' })
        expect(r.status).toBe(400)
        expect((await arquivosDaConta()).length).toBe(antes)
    })

    test('inimigo e skill usam o mesmo fluxo', async () => {
        enemy.findInimigoById.mockResolvedValue({ id: 'i1', run_id: 'r1', codigo: 'slime', nome: null, img: null })
        run.findRunById.mockResolvedValue({ id: 'r1', conta_id: CONTA })
        enemy.updateInimigoById.mockImplementation(async (id, d) => ({ id, run_id: 'r1', codigo: 'slime', ...d }))
        const ri = await request(app).put('/enemy/i1/aparencia').send({ contaId: CONTA, nome: 'Geleia' })
        expect(ri.status).toBe(200)
        expect(ri.body).toMatchObject({ nome: 'Geleia', personalizado: true })

        skill.findSkillById.mockResolvedValue({ id: 's1', codigo: 'bola_de_fogo', nome: null, img: null, dmg: 25, cost: 15, personagem_id: 'p1' })
        skill.updateSkillById.mockImplementation(async (id, d) => ({ id, codigo: 'bola_de_fogo', dmg: 25, cost: 15, ...d }))
        const rs = await request(app).put('/skill/s1/aparencia').send({ contaId: CONTA, nome: 'Fogão', dmg: 99999 })
        expect(rs.status).toBe(200)
        expect(skill.updateSkillById).toHaveBeenCalledWith('s1', { nome: 'Fogão', img: null, personalizado: true })
        expect(rs.body.dmg).toBe(25)
    })
})

describe('encontro com inimigo (UC003)', () => {
    test('POST /enemy cria a partir do catálogo, no padrão (201)', async () => {
        run.findRunById.mockResolvedValue({ id: 'r1', conta_id: CONTA })
        enemy.findInimigoByCodigoAndConta.mockResolvedValue(null)
        enemy.findSkillsByInimigo.mockResolvedValue([])
        enemy.insertInimigo.mockImplementation(async (d) => ({ id: 'novo', ...d }))
        enemy.insertSkills.mockImplementation(async (l) => l.map((s, i) => ({ id: `s${i}`, ...s })))

        const r = await request(app).post('/enemy').send({ contaId: CONTA, runId: 'r1', codigo: 'slime' })
        expect(r.status).toBe(201)
        expect(r.body.inimigo).toMatchObject({ nome: 'Slime', personalizado: false })
    })

    test('RISCO: tipo inexistente => 404; run alheia => 403', async () => {
        run.findRunById.mockResolvedValue({ id: 'r1', conta_id: CONTA })
        expect((await request(app).post('/enemy').send({ contaId: CONTA, runId: 'r1', codigo: 'dragao' })).status).toBe(404)

        run.findRunById.mockResolvedValue({ id: 'r1', conta_id: OUTRA })
        expect((await request(app).post('/enemy').send({ contaId: CONTA, runId: 'r1', codigo: 'slime' })).status).toBe(403)
        expect(enemy.insertInimigo).not.toHaveBeenCalled()
    })
})

describe('regras de jogo via HTTP', () => {
    test('POST /run/:id/next-turn em run pausada => 409', async () => {
        run.findRunById.mockResolvedValue({ id: 'r1', conta_id: CONTA, status: 'pausada', turnoAtual: 0 })
        expect((await request(app).post('/run/r1/next-turn').send({ contaId: CONTA })).status).toBe(409)
    })

    test('POST /skill/:id/use sem mp => 409', async () => {
        skill.findSkillById.mockResolvedValue({ id: 's1', codigo: 'bola_de_fogo', dmg: 25, cost: 10, personagem_id: 'p1', inimigo_id: null })
        pers.findPersonagemComConta.mockResolvedValue({ personagem: personagemRow({ mp: 1 }), conta_id: CONTA })
        expect((await request(app).post('/skill/s1/use').send({ contaId: CONTA })).status).toBe(409)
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

    test('rota inexistente => 404 JSON; cabeçalho x-powered-by desligado', async () => {
        const r = await request(app).get('/nao-existe')
        expect(r.status).toBe(404)
        expect(r.body).toEqual({ erro: 'Rota não encontrada' })
        expect(r.headers['x-powered-by']).toBeUndefined()
    })
})