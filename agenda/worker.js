// Agendador: só acorda no horário marcado. Não atende pedidos da internet.
import { garantirEsquema } from '../web/server/api.js';
import { agenda } from '../web/server/agenda.js';
export default {
  async scheduled(ev, env) { await garantirEsquema(env); console.log(JSON.stringify(await agenda(env, ev.scheduledTime))); },
  fetch: () => new Response('Não encontrado', { status: 404 }),
};
