const img = (c) => `/assets/default/inimigos/${c}.png`

export const INIMIGOS = [
    { codigo: 'slime',     nome_padrao: 'Slime',     img_padrao: img('slime'),     skills: ['gosma'] },
    { codigo: 'goblin',    nome_padrao: 'Goblin',    img_padrao: img('goblin'),    skills: ['facada', 'grito'] },
    { codigo: 'esqueleto', nome_padrao: 'Esqueleto', img_padrao: img('esqueleto'), skills: ['osso_arremessado'] }
]
