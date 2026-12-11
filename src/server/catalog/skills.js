const img = (c) => `/assets/default/skills/${c}.png`

export const SKILLS = [
    { codigo: 'golpe_forte',       nome_padrao: 'Golpe Forte',       img_padrao: img('golpe_forte'),       dmg: 15, cost: 5,  descricao: 'Um golpe pesado.' },
    { codigo: 'investida',         nome_padrao: 'Investida',         img_padrao: img('investida'),         dmg: 10, cost: 0,  descricao: 'Avança contra o alvo.' },
    { codigo: 'bola_de_fogo',      nome_padrao: 'Bola de Fogo',      img_padrao: img('bola_de_fogo'),      dmg: 25, cost: 15, descricao: 'Lança uma esfera flamejante.' },
    { codigo: 'raio_gelido',       nome_padrao: 'Raio Gélido',       img_padrao: img('raio_gelido'),       dmg: 18, cost: 10, descricao: 'Um raio de gelo.' },
    { codigo: 'golpe_furtivo',     nome_padrao: 'Golpe Furtivo',     img_padrao: img('golpe_furtivo'),     dmg: 20, cost: 8,  descricao: 'Ataque pelas costas.' },
    { codigo: 'veneno',            nome_padrao: 'Veneno',            img_padrao: img('veneno'),            dmg: 8,  cost: 6,  descricao: 'Envenena o alvo.' },
    { codigo: 'gosma',             nome_padrao: 'Gosma',             img_padrao: img('gosma'),             dmg: 6,  cost: 0,  descricao: 'Cospe gosma.' },
    { codigo: 'facada',            nome_padrao: 'Facada',            img_padrao: img('facada'),            dmg: 8,  cost: 0,  descricao: 'Ataque rápido.' },
    { codigo: 'grito',             nome_padrao: 'Grito',             img_padrao: img('grito'),             dmg: 0,  cost: 0,  descricao: 'Assusta o alvo.' },
    { codigo: 'osso_arremessado',  nome_padrao: 'Osso Arremessado',  img_padrao: img('osso_arremessado'),  dmg: 9,  cost: 0,  descricao: 'Arremessa um osso.' }
]
