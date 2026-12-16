import { jest } from '@jest/globals'

const repo = {
    findSkillsByPersonagem: jest.fn(),
    findSkillsByInimigo: jest.fn(),
    findSkillById: jest.fn(),
    updateSkillById: jest.fn(),
    findInimigoComConta: jest.fn(),
}
const pRepo = { findPersonagemComConta: jest.fn() }
const img = { salvarImagem: jest.fn(), removerImagem: jest.fn() }

jest.unstable_mockModule('../src/server/repository/skill.repository.js', () => ({ ...repo }))
jest.unstable_mockModule('../src/server/repository/personagem.repository.js', () => ({ ...pRepo }))
jest.unstable_mockModule('../src/server/utils/imagem.js', () => ({ ...img }))

const svc = await import('../src/server/services/skill.services.js')

const CONTA = '11111111-1111-4111-8111-111111111111'
const arquivo = { buffer: Buffer.from('png') }
const skillP = (over = {}) => ({
    id: 's1', codigo: 'bola_de_fogo', nome: null, img: null, personalizado: false,
    dmg: 25, cost: 15, personagem_id: 'p1', inimigo_id: null, ordem: 0, ...over,
})
const donoP = (conta_id = CONTA) => pRepo.findPersonagemComConta.mockResolvedValue({ personagem: { id: 'p1' }, conta_id })

beforeEach(() => {
    repo.updateSkillById.mockImplementation(async (id, d) => ({ ...skillP(), ...d }))
    img.salvarImagem.mockResolvedValue('/uploads/c/nova.png')
})

describe('API do módulo', () => {
    test('não expõe mais criação/remoção nem useSkill legado', () => {
        expect(Object.keys(svc).sort()).toEqual(['getSkill', 'listByOwner', 'updateAparencia'])
    })
})

describe('getSkill e updateAparencia', () => {
    beforeEach(() => {
        repo.findSkillById.mockResolvedValue(skillP())
        donoP()
    })

    test('getSkill aplica padrão do catálogo e bloqueia 403 de outra conta', async () => {
        expect(await svc.getSkill('s1', CONTA)).toMatchObject({ nome: 'Bola de Fogo', dmg: 25, cost: 15 })
        donoP('outra')
        await expect(svc.getSkill('s1', CONTA)).rejects.toMatchObject({ status: 403 })
    })

    test('editar só o nome preserva a imagem existente e ignora dmg/cost no body', async () => {
        repo.findSkillById.mockResolvedValue(skillP({ img: '/uploads/c/velha.png', personalizado: true }))
        const r = await svc.updateAparencia('s1', CONTA, { nome: 'Fogão', dmg: 99999, cost: 0 }, {})
        expect(repo.updateSkillById).toHaveBeenCalledWith('s1', {
            nome: 'Fogão',
            img: '/uploads/c/velha.png',
            personalizado: true,
        })
        expect(img.removerImagem).not.toHaveBeenCalled()
        expect(r.dmg).toBe(25)
    })

    test('trocar imagem via campo `img` substitui e apaga a antiga', async () => {
        repo.findSkillById.mockResolvedValue(skillP({ img: '/uploads/c/velha.png', personalizado: true }))
        await svc.updateAparencia('s1', CONTA, { nome: 'Fogão' }, { img: [arquivo] })
        expect(repo.updateSkillById).toHaveBeenCalledWith('s1', {
            nome: 'Fogão',
            img: '/uploads/c/nova.png',
            personalizado: true,
        })
        expect(img.removerImagem).toHaveBeenCalledWith(CONTA, '/uploads/c/velha.png')
    })
})
