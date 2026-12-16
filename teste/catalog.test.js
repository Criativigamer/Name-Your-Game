import fs from 'node:fs'
import path from 'node:path'
import { PERSONAGENS, INIMIGOS, SKILLS, getSkillBase, montarSkill } from '../src/server/catalog/index.js'

const unicos = (l) => new Set(l.map((i) => i.codigo)).size === l.length
const ASSETS_ROOT = path.resolve('assets')

describe('integridade do catálogo (dados fixos)', () => {
    test('códigos são únicos em cada tabela', () => {
        expect(unicos(PERSONAGENS)).toBe(true)
        expect(unicos(INIMIGOS)).toBe(true)
        expect(unicos(SKILLS)).toBe(true)
    })

    test('cada personagem possui 3 skills válidas e todo inimigo tem skills válidas', () => {
        for (const p of PERSONAGENS) {
            expect(p.skills).toHaveLength(3)
            for (const sc of p.skills) expect(getSkillBase(sc)).not.toBeNull()
        }
        for (const i of INIMIGOS) {
            expect(i.skills.length).toBeGreaterThan(0)
            for (const sc of i.skills) expect(getSkillBase(sc)).not.toBeNull()
        }
    })

    test('todos têm nome e imagem padrão e os arquivos existem em disco', () => {
        for (const i of [...PERSONAGENS, ...INIMIGOS, ...SKILLS]) {
            expect(i.nome_padrao).toEqual(expect.any(String))
            expect(i.nome_padrao.length).toBeGreaterThan(0)
            expect(i.img_padrao).toMatch(/^\/assets\//)
            const relativo = i.img_padrao.replace(/^\/assets\//, '')
            expect(fs.existsSync(path.join(ASSETS_ROOT, relativo))).toBe(true)
        }
        expect(fs.existsSync(path.join(ASSETS_ROOT, 'default/unknown.png'))).toBe(true)
    })

    test('stats são inteiros válidos (personagens, inimigos e skills)', () => {
        PERSONAGENS.forEach((p) => {
            expect(Number.isInteger(p.hp) && p.hp > 0).toBe(true)
            expect(Number.isInteger(p.mp) && p.mp >= 0).toBe(true)
        })
        INIMIGOS.forEach((i) => {
            expect(Number.isInteger(i.hp) && i.hp > 0).toBe(true)
        })
        SKILLS.forEach((s) => {
            expect(Number.isInteger(s.dmg) && s.dmg >= 0).toBe(true)
            expect(Number.isInteger(s.cost) && s.cost >= 0).toBe(true)
        })
    })

    test('montarSkill copia stats do catálogo e começa no padrão', () => {
        expect(montarSkill('bola_de_fogo', { personagem_id: 'p1', ordem: 1 })).toEqual({
            codigo: 'bola_de_fogo',
            dmg: 25,
            cost: 15,
            descricao: 'Lança uma esfera flamejante.',
            nome: null,
            img: null,
            personalizado: false,
            ordem: 1,
            personagem_id: 'p1',
        })
    })
})
