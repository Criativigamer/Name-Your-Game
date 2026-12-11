/** Funções puras de conta: normalização, validação de entrada e formato da resposta. */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const SENHA_MINIMA = 6
export const SENHA_MAXIMA = 128

/** E-mail sempre minúsculo e sem espaços, para o unique e o login não dependerem de caixa. */
export function normalizarEmail(email) {
    return String(email ?? '').trim().toLowerCase()
}

/**
 * Valida o corpo do cadastro (as mesmas regras do formulário do front, mais o teto da senha).
 * Retorna a mensagem de erro, ou null se estiver tudo certo.
 */
export function validarCadastro({ nome, email, senha }) {
    if (!String(nome ?? '').trim()) return 'Informe o nome.'
    if (String(nome).trim().length > 255) return 'Nome muito longo.'
    if (!EMAIL.test(normalizarEmail(email))) return 'E-mail inválido.'
    if (typeof senha !== 'string' || senha.length < SENHA_MINIMA) {
        return `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`
    }
    if (senha.length > SENHA_MAXIMA) return 'Senha muito longa.'
    return null
}

/**
 * Formato público da conta. O front lê `nome`, mas a coluna se chama `userName`;
 * a senha (hash) nunca sai do servidor.
 */
export function serializarConta(conta) {
    return { id: conta.id, nome: conta.userName, email: conta.email }
}
