// Edit imported messages in place; never delete or repost them.
require('dotenv').config({ quiet: true });
const fs = require('node:fs/promises');
const { REST, Routes } = require('discord.js');
const { MARKER, readHistory, saveJson, loadMapping, BACKUP } = require('./transfer-vouches');

async function run() {
  const target = process.env.SHARED_VOUCH_CHANNEL_ID;
  if (!/^\d{17,20}$/.test(target || '') || target === '1540730052059332710') throw new Error('Invalid destination.');
  const rest = new REST({ version: '10', retries: 0, timeout: 30000 }).setToken(process.env.DISCORD_TOKEN);
  const channel = await rest.get(Routes.channel(target));
  if (channel.guild_id !== process.env.GUILD_ID) throw new Error('Destination server mismatch.');
  const bot = await rest.get(Routes.user('@me'));
  const messages = await readHistory(rest, target);
  const mapping = await loadMapping(target);
  const changes = [];
  for (const message of messages) {
    if (message.author?.id !== bot.id) continue;
    const marked = message.embeds.find(e => (e.footer?.text || '').startsWith(MARKER));
    if (!marked) continue;
    const source = marked.footer.text.slice(MARKER.length);
    if (!/^\d{17,20}$/.test(source)) throw new Error('Unexpected import marker.');
    mapping[source] = message.id;
    const embeds = structuredClone(message.embeds);
    for (const embed of embeds) {
      if ((embed.footer?.text || '').startsWith(MARKER)) {
        delete embed.footer;
        delete embed.timestamp;
      }
    }
    changes.push({ message, embeds });
  }
  await fs.mkdir(BACKUP, { recursive: true });
  await saveJson(`footer-backup-${Date.now()}.json`, changes.map(c => c.message));
  // Save private source-to-message IDs before removing public markers; safe to resume.
  await saveJson('message-map.json', { target, mapping });
  console.log(`Found ${changes.length} imported messages to clean.`);
  if (!process.argv.includes('--apply')) { console.log('Use --apply to edit these messages in place.'); return; }
  for (const { message, embeds } of changes) {
    const updated = await rest.patch(Routes.channelMessage(target, message.id), { body: { embeds, allowed_mentions: { parse: [] } } });
    if (updated.embeds.some(e => (e.footer?.text || '').startsWith(MARKER) || e.timestamp)) throw new Error(`Footer/date still present on ${message.id}.`);
    if (JSON.stringify(updated.attachments.map(a => a.id).sort()) !== JSON.stringify(message.attachments.map(a => a.id).sort())) throw new Error(`Attachment verification failed on ${message.id}.`);
  }
  console.log(`Verified ${changes.length} messages: import footer/date removed; attachments retained. No reposts or counter changes.`);
}
run().catch(error => { console.error(`Cleanup stopped: ${error.message}`); process.exitCode = 1; });
