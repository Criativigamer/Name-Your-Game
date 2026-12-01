import { jest } from '@jest/globals'

const repo = { insertConta: jest.fn(), findContaByEmail: jest.fn() }
jest.unstable_mockModule('../../repository/conta.repository.js', () => ({ ...repo }))

const { registerUser, authenticate } = await import('../../services/conta.services.js')

const valido = { userName: 'ana', email: 'ana@x.com', senha: 'segredo123' }

describe('registerUser', () => {
    test.each([
        [{ email: 'a@x.com', senha: '123456' }],
        [{ userName: 'a', senha: '123456' }],
        [{ userName: 'a', email: 'a@x.com' }],
        [undefined]
    ])('400 com campos faltando: %j', async (body) => {
        await expect(registerUser(body)).rejects.toMatchObject({ status: 400 })
        expect(repo.insertConta).not.toHaveBeenCalled()
    })

    test('400 para senha curta', async () => {
        await expect(registerUser({ ...valido, senha: '123' })).rejects.toMatchObject({ status: 400 })
        expect(repo.insertConta).not.toHaveBeenCalled()
    })

    test('409 para e-mail duplicado e não insere', async () => {
        repo.findContaByEmail.mockResolvedValue({ id: '1' })
        await expect(registerUser(valido)).rejects.toMatchObject({ status: 409 })
        expect(repo.insertConta).not.toHaveBeenCalled()
    })

    test('RISCO: nunca grava a senha em texto puro (salt:hash)', async () => {
        repo.findContaByEmail.mockResolvedValue(null)
        repo.insertConta.mockImplementation(async (d) => ({ id: '1', ...d }))

        await registerUser(valido)

        const salvo = repo.insertConta.mock.calls[0][0]
        expect(salvo.senha).not.toBe(valido.senha)
        expect(salvo.senha).not.toContain(valido.senha)
        expect(salvo.senha).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/)
    })

    test('RISCO: mesma senha gera hashes diferentes (salt aleatório)', async () => {
        repo.findContaByEmail.mockResolvedValue(null)
        repo.insertConta.mockImplementation(async (d) => ({ id: '1', ...d }))

        await registerUser(valido)
        await registerUser({ ...valido, email: 'outro@x.com' })

        const [h1, h2] = repo.insertConta.mock.calls.map((c) => c[0].senha)
        expect(h1).not.toBe(h2)
    })
})

describe('authenticate', () => {
    async function contaCadastrada() {
        repo.findContaByEmail.mockResolvedValueOnce(null)
        repo.insertConta.mockImplementation(async (d) => ({ id: 'c1', ...d }))
        await registerUser(valido)
        return { id: 'c1', userName: 'ana', email: 'ana@x.com', senha: repo.insertConta.mock.calls[0][0].senha }
    }

    test('login correto devolve dados SEM o hash da senha', async () => {
        const conta = await contaCadastrada()
        repo.findContaByEmail.mockResolvedValue(conta)

        const r = await authenticate({ email: 'ana@x.com', senha: 'segredo123' })

        expect(r).toEqual({ id: 'c1', userName: 'ana', email: 'ana@x.com' })
        expect(r).not.toHaveProperty('senha')
    })

    test('senha errada => 401', async () => {
        const conta = await contaCadastrada()
        repo.findContaByEmail.mockResolvedValue(conta)
        await expect(authenticate({ email: 'ana@x.com', senha: 'errada123' }))
            .rejects.toMatchObject({ status: 401 })
    })

    test('RISCO: e-mail inexistente e senha errada dão a MESMA resposta (sem enumeração de usuários)', async () => {
        const conta = await contaCadastrada()

        repo.findContaByEmail.mockResolvedValue(null)
        const inexistente = await authenticate({ email: 'x@x.com', senha: 'qualquer1' }).catch((e) => e)

        repo.findContaByEmail.mockResolvedValue(conta)
        const errada = await authenticate({ email: 'ana@x.com', senha: 'errada123' }).catch((e) => e)

        expect(inexistente.status).toBe(401)
        expect(inexistente.status).toBe(errada.status)
        expect(inexistente.message).toBe(errada.message)
    })

    test('400 sem email ou senha', async () => {
        await expect(authenticate({ email: 'a@x.com' })).rejects.toMatchObject({ status: 400 })
        await expect(authenticate(undefined)).rejects.toMatchObject({ status: 400 })
    })
})
