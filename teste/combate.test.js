import {
    limitar,
    estaDerrotado,
    turnoDe,
    resultadoDaRun,
    aplicarDano,
    gastarMp,
    recuperarMp,
    podeUsarSkill,
    escolherAcaoDoInimigo,
} from '../src/server/utils/combate.js'

const heroi = (extra = {}) => ({ id: 'p1', hp: 50, hpMax: 100, mp: 30, mpMax: 100, ...extra })
const inimigo = (extra = {}) => ({ id: 'i1', hp: 50, hpMax: 50, ordem: 0, ...extra })

describe('limitar', () => {
    it('mantém o valor dentro do intervalo', () => {
        expect(limitar(150, 0, 100)).toBe(100)
        expect(limitar(-5, 0, 100)).toBe(0)
        expect(limitar(40, 0, 100)).toBe(40)
    })
})

describe('aplicarDano', () => {
    it('reduz o HP', () => {
        expect(aplicarDano(heroi(), 20)).toEqual({ hp: 30, danoCausado: 20 })
    })
    it('nunca deixa o HP abaixo de 0 e informa o dano efetivo', () => {
        expect(aplicarDano(heroi({ hp: 20 }), 50)).toEqual({ hp: 0, danoCausado: 20 })
    })
    it('funciona igualmente para inimigos', () => {
        expect(aplicarDano(inimigo({ hp: 15 }), 25)).toEqual({ hp: 0, danoCausado: 15 })
    })
    it('ignora dano negativo, nulo ou inválido', () => {
        expect(aplicarDano(heroi(), -10).hp).toBe(50)
        expect(aplicarDano(heroi(), null).hp).toBe(50)
        expect(aplicarDano(heroi(), 'abc').hp).toBe(50)
    })
    it('não altera o objeto original', () => {
        const p = heroi()
        aplicarDano(p, 10)
        expect(p.hp).toBe(50)
    })
})

describe('gastarMp', () => {
    it('desconta o custo', () => {
        expect(gastarMp(heroi(), 10)).toBe(20)
    })
    it('aceita custo null como 0', () => {
        expect(gastarMp(heroi(), null)).toBe(30)
    })
    it('lança erro sem MP suficiente', () => {
        expect(() => gastarMp(heroi(), 31)).toThrow('MP insuficiente.')
    })
})

describe('recuperarMp', () => {
    it('recupera até o teto mpMax', () => {
        expect(recuperarMp(heroi({ mp: 95 }), 10)).toBe(100)
    })
    it('derrotado não recupera', () => {
        expect(recuperarMp(heroi({ hp: 0 }), 10)).toBe(30)
    })
})

describe('turno e resultado', () => {
    it('par é do jogador, ímpar do inimigo', () => {
        expect(turnoDe(0)).toBe('personagem')
        expect(turnoDe(3)).toBe('inimigo')
    })
    it('derrota só quando todos os personagens têm HP 0', () => {
        expect(resultadoDaRun([heroi({ hp: 0 }), heroi({ hp: 0 })])).toBe('derrota')
        expect(resultadoDaRun([heroi({ hp: 0 }), heroi()])).toBeNull()
        expect(resultadoDaRun([])).toBeNull()
    })
    it('vitória quando todas as ondas foram derrotadas', () => {
        const ondas = [inimigo({ hp: 0, ordem: 0 }), inimigo({ hp: 0, ordem: 1 }), inimigo({ hp: 0, ordem: 2 })]
        expect(resultadoDaRun([heroi()], ondas, 3)).toBe('vitoria')
        expect(resultadoDaRun([heroi()], ondas.slice(0, 2), 3)).toBeNull()
        expect(resultadoDaRun([heroi()], [...ondas.slice(0, 2), inimigo({ hp: 10, ordem: 2 })], 3)).toBeNull()
    })
    it('estaDerrotado', () => {
        expect(estaDerrotado(heroi({ hp: 0 }))).toBe(true)
        expect(estaDerrotado(heroi())).toBe(false)
    })
})

describe('podeUsarSkill', () => {
    const base = { turnoAtual: 0, personagens: [heroi()], personagem: heroi(), skill: { cost: 10 } }

    it('libera quando tudo está certo', () => {
        expect(podeUsarSkill(base)).toEqual({ ok: true, motivo: null })
    })
    it('recusa fora do turno', () => {
        expect(podeUsarSkill({ ...base, turnoAtual: 1 }).motivo).toBe('Não é a sua vez.')
    })
    it('recusa personagem derrotado', () => {
        const morto = heroi({ hp: 0 })
        const r = podeUsarSkill({ ...base, personagem: morto, personagens: [morto, heroi({ id: 'p2' })] })
        expect(r.motivo).toBe('Este personagem está derrotado.')
    })
    it('recusa MP insuficiente', () => {
        expect(podeUsarSkill({ ...base, skill: { cost: 31 } }).motivo).toBe('MP insuficiente.')
    })
    it('recusa quando a run terminou por derrota ou vitória', () => {
        const morto = heroi({ hp: 0 })
        expect(podeUsarSkill({ ...base, personagem: morto, personagens: [morto] }).motivo).toBe('A run terminou.')

        const ondas = [inimigo({ hp: 0, ordem: 0 }), inimigo({ hp: 0, ordem: 1 }), inimigo({ hp: 0, ordem: 2 })]
        expect(podeUsarSkill({ ...base, inimigos: ondas, totalOndas: 3 }).motivo).toBe('A run terminou.')
    })
})

describe('escolherAcaoDoInimigo', () => {
    const skills = [{ id: 's1' }, { id: 's2' }]

    it('só escolhe alvos vivos', () => {
        const personagens = [heroi({ id: 'a', hp: 0 }), heroi({ id: 'b' })]
        const acao = escolherAcaoDoInimigo({ skills, personagens }, () => 0)
        expect(acao.alvo.id).toBe('b')
        expect(acao.skill.id).toBe('s1')
    })
    it('usa o sorteio injetado', () => {
        const acao = escolherAcaoDoInimigo({ skills, personagens: [heroi()] }, () => 0.99)
        expect(acao.skill.id).toBe('s2')
    })
    it('devolve null sem skill ou sem alvo vivo', () => {
        expect(escolherAcaoDoInimigo({ skills: [], personagens: [heroi()] })).toBeNull()
        expect(escolherAcaoDoInimigo({ skills, personagens: [heroi({ hp: 0 })] })).toBeNull()
    })
})
