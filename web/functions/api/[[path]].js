import { handle } from '../../server/api.js';
// o contexto vai junto para as notificações saírem depois da resposta (waitUntil)
export const onRequest = (ctx) => handle(ctx.request, ctx.env, ctx);
