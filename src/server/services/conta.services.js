import {userInServer} from '../repository/conta.repository.js'

export async function checkUser(req, res) {
    try{
        const { email, senha } = req.body
        const userReal =  await userInServer(email, senha)
        res.status(400)
    }catch(erro){
        res.error(erro)        
    }
}