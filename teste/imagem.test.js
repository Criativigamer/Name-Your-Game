import { mkdtemp, readdir, readFile, access, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmp = await mkdtemp(path.join(os.tmpdir(), 'nyg-img-'))
process.env.UPLOAD_DIR = tmp
const img = await import('../src/server/utils/imagem.js')

afterAll(() => rm(tmp, { recursive: true, force: true }))

const CONTA = '11111111-1111-4111-8111-111111111111'
const OUTRA = '22222222-2222-4222-8222-222222222222'
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16, 1)])
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16)])
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(16)])
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)])
const existe = (p) => access(p).then(() => true, () => false)
const arquivo = (url) => path.join(tmp, ...url.split('/').slice(2))

describe('detectarTipo (magic bytes)', () => {
    test.each([['png', PNG], ['jpg', JPG], ['gif', GIF], ['webp', WEBP]])('reconhece %s', (ext, buf) => {
        expect(img.detectarTipo(buf)).toBe(ext)
    })

    test.each([
        ['SVG (risco de script)', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')],
        ['HTML', Buffer.from('<html><script>alert(1)</script></html>')],
        ['executável (MZ)', Buffer.from([0x4d, 0x5a, 0x90, 0x00])],
        ['texto', Buffer.from('oi')],
        ['vazio', Buffer.alloc(0)]
    ])('RISCO: rejeita %s', (_, buf) => {
        expect(img.detectarTipo(buf)).toBeNull()
    })

    test('não-buffer => null', () => {
        expect(img.detectarTipo('png')).toBeNull()
        expect(img.detectarTipo(undefined)).toBeNull()
    })
})

describe('salvarImagem', () => {
    test('grava com nome gerado pelo servidor, dentro da pasta da conta', async () => {
        const url = await img.salvarImagem(CONTA, PNG)
        expect(url).toMatch(new RegExp(`^/uploads/${CONTA}/[0-9a-f-]{36}\\.png$`))
        expect((await readFile(arquivo(url))).equals(PNG)).toBe(true)
    })

    test('a extensão vem do CONTEÚDO, não do que o cliente diz', async () => {
        expect(await img.salvarImagem(CONTA, JPG)).toMatch(/\.jpg$/)
        expect(await img.salvarImagem(CONTA, WEBP)).toMatch(/\.webp$/)
    })

    test.each([
        ['SVG', Buffer.from('<svg onload="alert(1)"/>'), 400],
        ['texto disfarçado de png', Buffer.from('nao sou imagem'), 400],
        ['vazio', Buffer.alloc(0), 400]
    ])('RISCO: %s => %i', async (_, buf, status) => {
        await expect(img.salvarImagem(CONTA, buf)).rejects.toMatchObject({ status })
    })

    test('RISCO: acima do limite de 2 MB => 413 (limite exato é aceito)', async () => {
        const noLimite = Buffer.concat([PNG, Buffer.alloc(img.MAX_BYTES - PNG.length)])
        await expect(img.salvarImagem(CONTA, noLimite)).resolves.toBeDefined()
        await expect(img.salvarImagem(CONTA, Buffer.concat([noLimite, Buffer.alloc(1)])))
            .rejects.toMatchObject({ status: 413 })
    })

    test.each([['../../etc'], ['..'], [''], [undefined], ['abc/def']])('RISCO: contaId %p que não é uuid => 400 (path traversal)', async (id) => {
        await expect(img.salvarImagem(id, PNG)).rejects.toMatchObject({ status: 400 })
        expect(await readdir(tmp)).not.toContain('etc')
    })
})

describe('removerImagem (só apaga uploads da própria conta)', () => {
    test('remove o arquivo da conta', async () => {
        const url = await img.salvarImagem(CONTA, PNG)
        await img.removerImagem(CONTA, url)
        expect(await existe(arquivo(url))).toBe(false)
    })

    test('RISCO: outra conta NÃO consegue apagar o arquivo', async () => {
        const url = await img.salvarImagem(CONTA, PNG)
        await img.removerImagem(OUTRA, url)
        expect(await existe(arquivo(url))).toBe(true)
    })

    test.each([
        ['path traversal', `/uploads/${CONTA}/../${OUTRA}/x.png`],
        ['fora de /uploads', '/etc/passwd'],
        ['imagem padrão do catálogo', '/assets/default/personagens/mago.png'],
        ['URL externa', 'https://evil.com/x.png'],
        ['nome não-uuid', `/uploads/${CONTA}/../../app.js`]
    ])('RISCO: ignora %s', async (_, url) => {
        await expect(img.removerImagem(CONTA, url)).resolves.toBeUndefined()
    })

    test('null, undefined e arquivo inexistente não lançam erro', async () => {
        await expect(img.removerImagem(CONTA, null)).resolves.toBeUndefined()
        await expect(img.removerImagem(CONTA, undefined)).resolves.toBeUndefined()
        await expect(img.removerImagem(CONTA, `/uploads/${CONTA}/${'a'.repeat(8)}-aaaa-aaaa-aaaa-${'a'.repeat(12)}.png`))
            .resolves.toBeUndefined()
    })
})

describe('copiarImagem (cada linha é dona do próprio arquivo)', () => {
    test('duplica com novo nome e mesmo conteúdo; apagar um não afeta o outro', async () => {
        const url = await img.salvarImagem(CONTA, PNG)
        const copia = await img.copiarImagem(CONTA, url)
        expect(copia).not.toBe(url)
        expect((await readFile(arquivo(copia))).equals(PNG)).toBe(true)
        await img.removerImagem(CONTA, url)
        expect(await existe(arquivo(copia))).toBe(true)
    })

    test('RISCO: não copia arquivo de outra conta nem URL que não é upload', async () => {
        const url = await img.salvarImagem(CONTA, PNG)
        expect(await img.copiarImagem(OUTRA, url)).toBeNull()
        expect(await img.copiarImagem(CONTA, '/assets/default/x.png')).toBeNull()
        expect(await img.copiarImagem(CONTA, null)).toBeNull()
    })

    test('origem que sumiu do disco => null (sem quebrar)', async () => {
        const url = await img.salvarImagem(CONTA, PNG)
        await img.removerImagem(CONTA, url)
        expect(await img.copiarImagem(CONTA, url)).toBeNull()
    })
})
