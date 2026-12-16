const img = (c) => `/assets/default/personagens/${c}.png`

export const PERSONAGENS = [
    { codigo: 'guerreiro', nome_padrao: 'Guerreiro', img_padrao: img('guerreiro'), hp: 120, mp: 30,  skills: ['golpe_forte', 'investida', 'corte_giratorio'] },
    { codigo: 'mago',      nome_padrao: 'Mago',      img_padrao: img('mago'),      hp: 80,  mp: 100, skills: ['bola_de_fogo', 'raio_gelido', 'explosao_arcana'] },
    { codigo: 'ladino',    nome_padrao: 'Ladino',    img_padrao: img('ladino'),    hp: 90,  mp: 50,  skills: ['golpe_furtivo', 'veneno', 'lamina_sombria'] }
]
