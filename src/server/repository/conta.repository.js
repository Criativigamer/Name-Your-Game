import {db} from "../../database/index.js"
import { conta } from "../../database/schema/conta.js" 

export async function pushUsers(userName, email, senha){
    await db.insert(conta).values({userName: userName, email: email, senha: senha});
}

export async function userInServer(email, senha){
    const userSearch = await db.select().from(conta).where(and(eq(conta.email, email), eq(conta.senha, senha))).limit(1);
    userInServer = userSearch.length > 0;
}