// Agendador: só acorda no horário marcado. Não atende pedidos da internet.
// As tabelas são criadas pela API (Pages) na primeira abertura do sistema depois de publicar.
import { agenda } from '../web/server/agenda.js';
export default {
  async scheduled(ev, env) { console.log(JSON.stringify(await agenda(env, ev.scheduledTime))); },
  fetch: () => new Response('Não encontrado', { status: 404 }),
};
