const express = require('express');
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const app = express();
app.get('/', (req,res)=>res.send('Bot dey online'));
app.listen(process.env.PORT || 3000);
const badWords = ['fuck','bitch','scam','bet9ja'];
const warnings = {};
async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const sock = makeWASocket({ auth: state, logger: pino({level:'silent'}) });
  sock.ev.on('creds.update', saveCreds);
  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      const code = await sock.requestPairingCode(process.env.BOT_NUMBER);
      console.log('PAIRING CODE:', code);
    }, 3000);
  }
  sock.ev.on('connection.update', ({connection,lastDisconnect}) => {
    if (connection === 'open') console.log('BOT CONNECTED!');
    if (connection === 'close' && lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) start();
  });
  sock.ev.on('messages.upsert', async ({messages}) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;
    const jid = msg.key.remoteJid;
    if (!jid.endsWith('@g.us')) return;
    const sender = msg.key.participant;
    const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').toLowerCase();
    const isRubbish = text.includes('http') || text.includes('chat.whatsapp.com') || badWords.some(w=>text.includes(w));
    if (!isRubbish) return;
    await sock.sendMessage(jid, { delete: msg.key });
    warnings[sender] = (warnings[sender]||0)+1;
    if (warnings[sender] >= 2) {
      await sock.groupParticipantsUpdate(jid, [sender], 'remove');
    } else {
      await sock.sendMessage(jid, { text: `@${sender.split('@')[0]} warning 1/2. No post link/rubbish again.`, mentions:[sender] });
    }
  });
}
start();
