import { PERSONAGENS, INIMIGOS, SKILLS, getSkillBase, montarSkill } from '../../catalog/index.js'

const unicos = (l) => new Set(l.map((i) => i.codigo)).size === l.length

describe('integridade do catálogo (dados fixos)', () => {
    test('códigos são únicos em cada tabela', () => {
        expect(unicos(PERSONAGENS)).toBe(true)
        expect(unicos(INIMIGOS)).toBe(true)
        expect(unicos(SKILLS)).toBe(true)
    })

    test('RISCO: toda skill referenciada por personagem/inimigo existe (senão o insert quebra em runtime)', () => {
        for (const dono of [...PERSONAGENS, ...INIMIGOS]) {
            expect(dono.skills.length).toBeGreaterThan(0)
            for (const sc of dono.skills) expect(getSkillBase(sc)).not.toBeNull()
        }
    })

    test('todos têm nome e imagem padrão (o pop-up pode vir vazio)', () => {
        for (const i of [...PERSONAGENS, ...INIMIGOS, ...SKILLS]) {
            expect(i.nome_padrao).toEqual(expect.any(String))
            expect(i.nome_padrao.length).toBeGreaterThan(0)
            expect(i.img_padrao).toMatch(/^\/assets\//)
        }
    })

    test('stats são inteiros válidos', () => {
        PERSONAGENS.forEach((p) => {
            expect(Number.isInteger(p.hp) && p.hp > 0).toBe(true)
            expect(Number.isInteger(p.mp) && p.mp >= 0).toBe(true)
        })
        SKILLS.forEach((s) => {
            expect(Number.isInteger(s.dmg) && s.dmg >= 0).toBe(true)
            expect(Number.isInteger(s.cost) && s.cost >= 0).toBe(true)
        })
    })

    test('montarSkill copia stats do catálogo e começa no padrão', () => {
        expect(montarSkill('bola_de_fogo', { personagem_id: 'p1' })).toEqual({
            codigo: 'bola_de_fogo', dmg: 25, cost: 15, descricao: 'Lança uma esfera flamejante.',
            nome: null, img: null, personalizado: false, personagem_id: 'p1'
        })
    })
})
