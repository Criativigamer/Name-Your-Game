const img = (c) => `/assets/default/inimigos/${c}.png`

export const INIMIGOS = [
    { codigo: 'slime',     nome_padrao: 'Slime',     img_padrao: img('slime'),     hp: 50,  skills: ['gosma'] },
    { codigo: 'goblin',    nome_padrao: 'Goblin',    img_padrao: img('goblin'),    hp: 75,  skills: ['facada', 'grito'] },
    { codigo: 'esqueleto', nome_padrao: 'Esqueleto', img_padrao: img('esqueleto'), hp: 100, skills: ['osso_arremessado'] }
]
