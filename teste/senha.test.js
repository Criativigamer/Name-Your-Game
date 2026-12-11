import { hashSenha, verificarSenha } from '../utils/senha.js'
import { normalizarEmail, validarCadastro, serializarConta } from '../utils/conta.js'

describe('senha (scrypt)', () => {
    it('confere a senha certa e recusa a errada', async () => {
        const hash = await hashSenha('segredo123')
        expect(await verificarSenha('segredo123', hash)).toBe(true)
        expect(await verificarSenha('segredo124', hash)).toBe(false)
    })
    it('não guarda a senha em texto e gera hashes diferentes (salt)', async () => {
        const a = await hashSenha('segredo123')
        const b = await hashSenha('segredo123')
        expect(a.includes('segredo123')).toBe(false)
        expect(a === b).toBe(false)
        expect(a.length < 255).toBe(true)
    })
    it('hash malformado vira false, sem lançar erro', async () => {
        expect(await verificarSenha('x', 'lixo')).toBe(false)
        expect(await verificarSenha('x', null)).toBe(false)
    })
})

describe('validarCadastro', () => {
    const ok = { nome: 'Ana', email: 'ana@exemplo.com', senha: '123456' }
    it('aceita dados válidos', () => {
        expect(validarCadastro(ok)).toBeNull()
    })
    it('recusa nome vazio, e-mail inválido e senha curta', () => {
        expect(validarCadastro({ ...ok, nome: '  ' })).toBe('Informe o nome.')
        expect(validarCadastro({ ...ok, email: 'ana@' })).toBe('E-mail inválido.')
        expect(validarCadastro({ ...ok, senha: '123' })).toBe('A senha precisa ter pelo menos 6 caracteres.')
    })
})

describe('conta', () => {
    it('normaliza o e-mail', () => {
        expect(normalizarEmail('  Ana@Exemplo.COM ')).toBe('ana@exemplo.com')
    })
    it('serializa com nome e sem senha', () => {
        expect(serializarConta({ id: '1', userName: 'Ana', email: 'a@b.c', senha: 'hash' })).toEqual({
            id: '1',
            nome: 'Ana',
            email: 'a@b.c',
        })
    })
})
