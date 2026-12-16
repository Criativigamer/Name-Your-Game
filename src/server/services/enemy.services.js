import {
    insertInimigo,
    findInimigoComConta,
    updateInimigoById,
    findInimigoByCodigoAndConta,
    buscarInimigosDaRun,
    findSkillsByInimigo,
    insertSkills,
} from '../repository/enemy.repository.js'
import { buscarRunPorId } from '../repository/run.repository.js'
import { INIMIGOS, getInimigoBase, montarSkill } from '../catalog/index.js'
import { copiarImagem, salvarImagem, removerImagem } from '../utils/imagem.js'
import { aplicarAparencia, lerNome, viewInimigo, viewSkill } from '../utils/aparencia.js'
import { httpError } from '../utils/http.js'

const CAMPOS_IMAGEM = ['img_idle', 'img_act']
const HP_PADRAO_CUSTOM = 60
const SKILLS_PADRAO_CUSTOM = ['gosma']

async function assertRunOwner(runId, contaId) {
    if (!contaId) throw httpError(401, 'Conta não identificada.')
    const run = await buscarRunPorId(runId)
    if (!run) throw httpError(404, 'Run não encontrada.')
    if (run.conta_id !== contaId) throw httpError(403, 'Esta run não pertence à sua conta.')
    return run
}

async function loadOwned(id, contaId) {
    if (!contaId) throw httpError(401, 'Conta não identificada.')
    const achado = await findInimigoComConta(id)
    if (!achado) throw httpError(404, 'Inimigo não encontrado.')
    if (achado.conta_id !== contaId) throw httpError(403, 'Inimigo de outra conta.')
    return achado.inimigo
}

/** RF003 — busca o template de personalização salvo na conta para um tipo/código de inimigo. */
export async function buscarPorTipo(tipo, contaId) {
    if (!contaId) throw httpError(401, 'Conta não identificada.')
    const codigo = String(tipo ?? '').trim().toLowerCase()
    if (!codigo) throw httpError(400, 'Informe o tipo do inimigo.')

    const modelo = await findInimigoByCodigoAndConta(contaId, codigo)
    if (!modelo) throw httpError(404, 'Nenhum inimigo personalizado encontrado para este tipo.')
    return viewInimigo(modelo)
}

export async function listEnemies(runId, contaId) {
    await assertRunOwner(runId, contaId)
    return (await buscarInimigosDaRun(runId)).map(viewInimigo)
}

/** RF001 — atualiza nome e/ou sprites (img_idle, img_act) de um inimigo existente na run. */
export async function updateAparencia(id, contaId, body, files) {
    const atual = await loadOwned(id, contaId)
    const row = await aplicarAparencia({
        contaId,
        atual,
        body,
        files,
        camposImagem: CAMPOS_IMAGEM,
        gravar: (dados) => updateInimigoById(id, dados),
    })
    return viewInimigo(row)
}

/**
 * UC003 / RF003 (fluxo `/inimigo/novo` + template por tipo na conta):
 * - Salva a personalização (nome + img_idle/img_act) como template daquele `tipo`/`codigo` na conta.
 * - Se a run já possui um inimigo com o mesmo `codigo` (incluindo o inimigo ativo), atualiza-o diretamente.
 * - Caso contrário, cria o inimigo na run (na posição da onda do catálogo, se for do catálogo, ou ao final),
 *   reutilizando assets do template existente na conta se novos arquivos não forem enviados.
 */
export async function registerEnemy({ contaId, body = {}, files } = {}) {
    const runId = body?.run_id ?? body?.runId
    const codigo = String(body?.codigo ?? body?.tipo ?? '').trim().toLowerCase()
    if (!runId || !codigo) throw httpError(400, 'run_id e tipo/codigo são obrigatórios.')
    await assertRunOwner(runId, contaId)

    const nomeValidado = lerNome(body)
    const arquivoIdle = files?.img_idle?.[0] ?? null
    const arquivoAct = files?.img_act?.[0] ?? null
    const temNovosArquivos = Boolean(arquivoIdle || arquivoAct)

    const inimigosDaRun = await buscarInimigosDaRun(runId)
    const existenteNaRun =
        inimigosDaRun.find((i) => i.codigo === codigo && i.hp > 0) ??
        inimigosDaRun.find((i) => i.codigo === codigo) ??
        null

    const modelo = await findInimigoByCodigoAndConta(contaId, codigo)

    // Caso 1: a run já possui este tipo (ex.: inimigo ativo) -> atualiza diretamente
    if (existenteNaRun) {
        const arquivosNovos = []
        const antigosParaRemover = []
        try {
            let imgIdle = existenteNaRun.img_idle
            let imgAct = existenteNaRun.img_act

            if (arquivoIdle) {
                imgIdle = await salvarImagem(contaId, arquivoIdle.buffer)
                arquivosNovos.push(imgIdle)
                if (existenteNaRun.img_idle) antigosParaRemover.push(existenteNaRun.img_idle)
            } else if (!imgIdle && modelo?.img_idle) {
                imgIdle = await copiarImagem(contaId, modelo.img_idle)
                if (imgIdle) arquivosNovos.push(imgIdle)
            }

            if (arquivoAct) {
                imgAct = await salvarImagem(contaId, arquivoAct.buffer)
                arquivosNovos.push(imgAct)
                if (existenteNaRun.img_act) antigosParaRemover.push(existenteNaRun.img_act)
            } else if (!imgAct && modelo?.img_act) {
                imgAct = await copiarImagem(contaId, modelo.img_act)
                if (imgAct) arquivosNovos.push(imgAct)
            }

            const nomeFinal = nomeValidado ?? modelo?.nome ?? existenteNaRun.nome ?? null
            const atualizado = await updateInimigoById(existenteNaRun.id, {
                nome: nomeFinal,
                img_idle: imgIdle,
                img_act: imgAct,
                personalizado: true,
            })

            await Promise.all(antigosParaRemover.map((u) => removerImagem(contaId, u)))
            const skills = await findSkillsByInimigo(atualizado.id)
            return {
                inimigo: viewInimigo(atualizado),
                skills: skills.map(viewSkill),
                reutilizado: Boolean(modelo && !temNovosArquivos),
                atualizadoAtivo: true,
            }
        } catch (err) {
            await Promise.all(arquivosNovos.map((u) => removerImagem(contaId, u)))
            throw err
        }
    }

    // Caso 2: cria o inimigo na run (respeitando a ordem da onda se for do catálogo)
    const base = getInimigoBase(codigo)
    const indiceCatalogo = INIMIGOS.findIndex((i) => i.codigo === codigo)
    const ordem = indiceCatalogo >= 0 ? indiceCatalogo : inimigosDaRun.length
    const hpBase = base?.hp ?? HP_PADRAO_CUSTOM
    const skillsBase = base?.skills ?? SKILLS_PADRAO_CUSTOM
    const skillsModelo = modelo ? await findSkillsByInimigo(modelo.id) : []

    const arquivosSalvos = []
    try {
        let imgIdle = null
        let imgAct = null

        if (arquivoIdle) {
            imgIdle = await salvarImagem(contaId, arquivoIdle.buffer)
            arquivosSalvos.push(imgIdle)
        } else if (modelo?.img_idle) {
            imgIdle = await copiarImagem(contaId, modelo.img_idle)
            if (imgIdle) arquivosSalvos.push(imgIdle)
        }

        if (arquivoAct) {
            imgAct = await salvarImagem(contaId, arquivoAct.buffer)
            arquivosSalvos.push(imgAct)
        } else if (modelo?.img_act) {
            imgAct = await copiarImagem(contaId, modelo.img_act)
            if (imgAct) arquivosSalvos.push(imgAct)
        }

        const nomeFinal = nomeValidado ?? modelo?.nome ?? null
        const personalizado = Boolean(nomeFinal || imgIdle || imgAct || modelo)

        const novoInimigo = await insertInimigo({
            run_id: runId,
            codigo,
            nome: nomeFinal,
            img_idle: imgIdle,
            img_act: imgAct,
            personalizado,
            ordem,
            hp: hpBase,
            hpMax: hpBase,
        })

        const linhasSkills = []
        for (let i = 0; i < skillsBase.length; i++) {
            const sc = skillsBase[i]
            const m = skillsModelo.find((s) => s.codigo === sc)
            let imgSkill = null
            if (m?.img) {
                imgSkill = await copiarImagem(contaId, m.img)
                if (imgSkill) arquivosSalvos.push(imgSkill)
            }
            linhasSkills.push(
                montarSkill(sc, {
                    inimigo_id: novoInimigo.id,
                    ordem: i,
                    nome: m?.nome ?? null,
                    img: imgSkill,
                    personalizado: Boolean(m?.personalizado),
                })
            )
        }

        const skills = await insertSkills(linhasSkills)
        return {
            inimigo: viewInimigo(novoInimigo),
            skills: skills.map(viewSkill),
            reutilizado: Boolean(modelo && !temNovosArquivos),
            atualizadoAtivo: false,
        }
    } catch (err) {
        await Promise.all(arquivosSalvos.map((u) => removerImagem(contaId, u)))
        throw err
    }
}
