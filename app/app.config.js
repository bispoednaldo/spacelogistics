// app.json continua valendo. Aqui só se acrescenta o Firebase quando o arquivo dele existe (não vai para o repositório):
// sem ele o app compila e funciona igual, apenas sem os avisos do servidor.
const fs = require('fs'), path = require('path');
module.exports = ({ config }) => fs.existsSync(path.join(__dirname, 'google-services.json'))
  ? { ...config, android: { ...config.android, googleServicesFile: './google-services.json' }, extra: { ...config.extra, push: true } }
  : config;
