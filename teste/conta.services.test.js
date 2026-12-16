import { jest } from '@jest/globals'

process.env.JWT_SECRET = 'segredo-de-teste-super-seguro-32-chars'

const repo = { insertConta: jest.fn(), findContaByEmail: jest.fn() }
jest.unstable_mockModule('../src/server/repository/conta.repository.js', () => ({ ...repo }))

const { registerUser, authenticate } = await import('../src/server/services/conta.services.js')

const valido = { nome: 'Ana', email: 'Ana@Exemplo.COM', senha: 'segredo123' }

describe('registerUser', () => {
    test.each([
        [{ email: 'a@x.com', senha: '123456' }],
        [{ nome: 'Ana', senha: '123456' }],
        [{ nome: 'Ana', email: 'a@x.com' }],
        [{ nome: 'Ana', email: 'email-invalido', senha: '123456' }],
        [undefined],
    ])('400 com dados inválidos ou faltando: %j', async (body) => {
        await expect(registerUser(body)).rejects.toMatchObject({ status: 400 })
        expect(repo.insertConta).not.toHaveBeenCalled()
    })

    test('400 para senha curta', async () => {
        await expect(registerUser({ ...valido, senha: '123' })).rejects.toMatchObject({ status: 400 })
        expect(repo.insertConta).not.toHaveBeenCalled()
    })

    test('409 para e-mail duplicado (case-insensitive) e não insere', async () => {
        repo.findContaByEmail.mockResolvedValue({ id: '1' })
        await expect(registerUser(valido)).rejects.toMatchObject({ status: 409 })
        expect(repo.findContaByEmail).toHaveBeenCalledWith('ana@exemplo.com')
        expect(repo.insertConta).not.toHaveBeenCalled()
    })

    test('normaliza e-mail, grava hash scrypt assíncrono e já devolve { conta: { id, nome, email }, token }', async () => {
        repo.findContaByEmail.mockResolvedValue(null)
        repo.insertConta.mockImplementation(async (d) => ({ id: 'c1', userName: d.userName, email: d.email }))

        const res = await registerUser(valido)

        const salvo = repo.insertConta.mock.calls[0][0]
        expect(salvo.email).toBe('ana@exemplo.com')
        expect(salvo.senha).not.toContain(valido.senha)
        expect(salvo.senha).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/)
        expect(res).toEqual({
            conta: { id: 'c1', nome: 'Ana', email: 'ana@exemplo.com' },
            token: expect.any(String),
        })
    })

    test('aceita userName como fallback de nome', async () => {
        repo.findContaByEmail.mockResolvedValue(null)
        repo.insertConta.mockImplementation(async (d) => ({ id: 'c2', userName: d.userName, email: d.email }))

        const res = await registerUser({ userName: 'Beto', email: 'b@x.com', senha: 'segredo123' })
        expect(res.conta.nome).toBe('Beto')
    })
})

describe('authenticate', () => {
    async function contaCadastrada() {
        repo.findContaByEmail.mockResolvedValueOnce(null)
        repo.insertConta.mockImplementation(async (d) => ({ id: 'c1', ...d }))
        await registerUser(valido)
        return {
            id: 'c1',
            userName: 'Ana',
            email: 'ana@exemplo.com',
            senha: repo.insertConta.mock.calls[0][0].senha,
        }
    }

    test('login correto normaliza e-mail e devolve { conta, token } SEM hash da senha', async () => {
        const conta = await contaCadastrada()
        repo.findContaByEmail.mockResolvedValue(conta)

        const r = await authenticate({ email: '  ANA@exemplo.com ', senha: 'segredo123' })

        expect(repo.findContaByEmail).toHaveBeenLastCalledWith('ana@exemplo.com')
        expect(r).toEqual({
            conta: { id: 'c1', nome: 'Ana', email: 'ana@exemplo.com' },
            token: expect.any(String),
        })
        expect(r.conta).not.toHaveProperty('senha')
    })

    test('RISCO: e-mail inexistente e senha errada dão a MESMA resposta 401', async () => {
        const conta = await contaCadastrada()

        repo.findContaByEmail.mockResolvedValue(null)
        const inexistente = await authenticate({ email: 'x@x.com', senha: 'qualquer1' }).catch((e) => e)

        repo.findContaByEmail.mockResolvedValue(conta)
        const errada = await authenticate({ email: 'ana@exemplo.com', senha: 'errada123' }).catch((e) => e)

        expect(inexistente.status).toBe(401)
        expect(inexistente.status).toBe(errada.status)
        expect(inexistente.message).toBe(errada.message)
    })

    test('400 sem email ou senha', async () => {
        await expect(authenticate({ email: 'a@x.com' })).rejects.toMatchObject({ status: 400 })
        await expect(authenticate(undefined)).rejects.toMatchObject({ status: 400 })
    })
})
