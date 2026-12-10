// Run without --apply first. This migration never changes vouch counters.
const fs = require('node:fs/promises');
const path = require('node:path');
const { REST, Routes } = require('discord.js');
const { buildVouchEmbed } = require('../src/utils/vouchSystem');

const SOURCE_GUILD = '1476445098148364451';
const SOURCE_CHANNEL = '1540730052059332710';
const EXPECTED_COUNT = 94;
const MARKER = `Imported vouch ${SOURCE_CHANNEL}/`;
const BACKUP = path.join(__dirname, '..', '.vouch-transfer', SOURCE_CHANNEL);

function parseVouch(message) {
  const embed = (message.embeds || []).find(e => /creator/i.test(e.description || '') ||
    (e.fields || []).some(f => /creator/i.test(f.name)));
  const text = embed?.description || message.content || '';
  if (!/vouch/i.test(`${embed?.title || ''}\n${text}`)) return null;
  const fields = {};
  let active = null;
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const match = line.replace(/<a?:\w+:\d+>/g, '').match(/^[^\p{L}\p{N}]*\*{0,2}(creator|buyer|order|rating|rate|feedback)\*{0,2}\s*(?::|⏤|—)\s*(.*)$/iu);
    if (match) {
      active = match[1].toLowerCase();
      fields[active] = line.match(new RegExp(`\\b${active}\\*{0,2}\\s*(?::|⏤|—)\\*{0,2}\\s*(.*)$`, 'i'))[1].trim();
    } else if (active === 'feedback') {
      fields.feedback += `\n${line}`;
    }
  }
  for (const field of embed?.fields || []) {
    const key = field.name.replace(/<a?:\w+:\d+>/g, '').match(/\b(creator|buyer|order|rating|rate|feedback)\b/i)?.[1]?.toLowerCase();
    if (key) fields[key] = field.value.trim();
  }
  const creatorId = fields.creator?.match(/<@!?(\d{17,20})>/)?.[1];
  const buyerId = fields.buyer?.match(/^<@!?(\d{17,20})>$/)?.[1];
  const feedbackLines = (fields.feedback || '').trim().split('\n');
  // Older embeds ended the quoted review with a standalone custom-emoji border.
  while (feedbackLines.length && (!feedbackLines.at(-1).trim() || /^(?:\s*<a?:\w+:\d+>\s*){3,}$/.test(feedbackLines.at(-1)))) feedbackLines.pop();
  const feedback = feedbackLines.join('\n').trim().replace(/^꒰/, '').replace(/^> ?/gm, '');
  if (!creatorId || !fields.buyer || !fields.order || !(fields.rating || fields.rate) || !feedback) {
    throw new Error(`Cannot safely parse vouch ${message.id}; inspect source.json before continuing.`);
  }
  return {
    sourceId: message.id,
    creator: { creatorUserId: creatorId },
    buyerUserId: buyerId || null,
    buyerText: buyerId ? null : fields.buyer,
    orderType: fields.order,
    rating: fields.rating || fields.rate,
    feedback,
    timestamp: message.timestamp,
    images: collectImages(message)
  };
}

function collectImages(message) {
  const urls = [];
  const seen = new Set();
  for (const attachment of message.attachments || []) {
    if (!/^image\//.test(attachment.content_type || '') && !/\.(png|jpe?g|webp|gif|bmp|avif)(\?|$)/i.test(attachment.filename || '')) {
      throw new Error(`Unsupported attachment in ${message.id}; refusing to omit it.`);
    }
    urls.push(attachment.url);
  }
  for (const embed of message.embeds || []) {
    if (embed.image?.url && !embed.image.url.startsWith('attachment://')) urls.push(embed.image.url);
  }
  return urls.filter(url => {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') throw new Error('Image must use HTTPS.');
    const key = `${parsed.host}${parsed.pathname}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function readHistory(rest, channel) {
  const messages = [];
  let before;
  for (;;) {
    const query = new URLSearchParams({ limit: '100' });
    if (before) query.set('before', before);
    const batch = await rest.get(Routes.channelMessages(channel), { query });
    messages.push(...batch);
    if (batch.length < 100) break;
    before = batch.at(-1).id;
  }
  return messages.sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : 1);
}

async function saveJson(name, value) {
  const target = path.join(BACKUP, name);
  await fs.writeFile(`${target}.tmp`, JSON.stringify(value, null, 2));
  await fs.rename(`${target}.tmp`, target);
}

function migratedIds(messages, botId, mapping = {}) {
  const present = new Set(messages.filter(m => m.author?.id === botId).map(m => m.id));
  return new Set([...Object.entries(mapping).filter(([, id]) => present.has(id)).map(([source]) => source), ...messages.filter(m => m.author?.id === botId).flatMap(m =>
    (m.embeds || []).map(e => e.footer?.text || '').filter(t => t.startsWith(MARKER)).map(t => t.slice(MARKER.length)))]);
}

async function loadMapping(target) {
  try {
    const saved = JSON.parse(await fs.readFile(path.join(BACKUP, 'message-map.json'), 'utf8'));
    if (saved.target !== target) throw new Error('Migration mapping belongs to another channel.');
    return saved.mapping;
  } catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}

async function run() {
  require('dotenv').config({ quiet: true });
  const countOption = process.argv.find(arg => arg.startsWith('--expected-count='));
  const expectedCount = countOption ? Number(countOption.split('=')[1]) : EXPECTED_COUNT;
  if (!Number.isSafeInteger(expectedCount) || expectedCount < 1) throw new Error('--expected-count must be a positive integer.');
  const target = process.env.SHARED_VOUCH_CHANNEL_ID;
  if (!process.env.DISCORD_TOKEN || !/^\d{17,20}$/.test(target || '') || target === SOURCE_CHANNEL) {
    throw new Error('Configure DISCORD_TOKEN and a different SHARED_VOUCH_CHANNEL_ID in .env.');
  }
  const rest = new REST({ version: '10', retries: 0, timeout: 30000 }).setToken(process.env.DISCORD_TOKEN);
  const sourceChannel = await rest.get(Routes.channel(SOURCE_CHANNEL));
  const targetChannel = await rest.get(Routes.channel(target));
  const bot = await rest.get(Routes.user('@me'));
  if (sourceChannel.guild_id !== SOURCE_GUILD || targetChannel.guild_id !== process.env.GUILD_ID) {
    throw new Error('Source or destination server does not match the expected configuration.');
  }
  await fs.mkdir(BACKUP, { recursive: true });
  const source = await readHistory(rest, SOURCE_CHANNEL);
  const destination = await readHistory(rest, target);
  await saveJson('source.json', source);
  await saveJson('destination-before.json', destination);
  const entries = source.map(parseVouch).filter(Boolean);
  if (entries.length !== expectedCount) throw new Error(`Found ${entries.length} vouches, expected ${expectedCount}. No posts made. Inspect source.json; use --expected-count=N only after reviewing the discrepancy.`);
  const mapping = await loadMapping(target);
  const done = migratedIds(destination, bot.id, mapping);
  // Older text imports have no reliable source IDs. Stop for reconciliation instead of doubling them.
  const untracked = destination.filter(m => !Object.values(mapping).includes(m.id) && (m.embeds || []).some(e =>
    /vouch/i.test(`${e.title || ''} ${e.description || ''}`) && /creator/i.test(e.description || '') &&
    !(e.footer?.text || '').startsWith(MARKER)));
  if (untracked.length) throw new Error(`Destination contains ${untracked.length} untracked vouches. Reconcile destination-before.json before importing; no posts made.`);
  const prepared = [];
  for (const entry of entries) {
    const files = [];
    for (let i = 0; i < entry.images.length; i++) {
      const response = await fetch(entry.images[i], { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`Image download failed for ${entry.sourceId}: HTTP ${response.status}`);
      const type = (response.headers.get('content-type') || '').split(';')[0];
      const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/avif': 'avif' }[type];
      if (!extension) throw new Error(`Unexpected image type for ${entry.sourceId}: ${type}`);
      const data = Buffer.from(await response.arrayBuffer());
      if (!data.length || data.length > 10 * 1024 * 1024) throw new Error(`Image size requires review for ${entry.sourceId}.`);
      const name = `${entry.sourceId}-${i}.${extension}`;
      await fs.writeFile(path.join(BACKUP, name), data);
      files.push({ name, data });
    }
    if (files.length > 10) throw new Error(`Too many images in ${entry.sourceId}.`);
    const embed = buildVouchEmbed({ ...entry, proofAttachmentName: files[0]?.name }).toJSON();
    const embeds = [embed, ...files.slice(1).map(file => ({ image: { url: `attachment://${file.name}` } }))];
    if (embeds.reduce((sum, e) => sum + (e.description?.length || 0) + (e.footer?.text.length || 0), 0) > 6000 || embed.description.length > 4096) {
      throw new Error(`Vouch ${entry.sourceId} exceeds Discord embed limits.`);
    }
    prepared.push({ entry, files, embeds });
  }
  await saveJson('preview.json', prepared.map(p => ({ sourceId: p.entry.sourceId, embeds: p.embeds, files: p.files.map(f => f.name), alreadyTransferred: done.has(p.entry.sourceId) })));
  console.log(`Prepared ${entries.length} vouches and ${prepared.reduce((n, p) => n + p.files.length, 0)} images. Already transferred: ${done.size}. Backup: ${BACKUP}`);
  if (!process.argv.includes('--apply')) {
    console.log(`Preview only. Review preview.json, then run node scripts/transfer-vouches.js --expected-count=${expectedCount} --apply. Counters will stay unchanged.`);
    return;
  }
  // The source marker and Discord nonce cover retries, including a lost send response.
  for (const { entry, files, embeds } of prepared) {
    if (done.has(entry.sourceId)) continue;
    const sent = await rest.post(Routes.channelMessages(target), {
      body: { embeds, allowed_mentions: { parse: [] }, nonce: entry.sourceId, enforce_nonce: true },
      files
    });
    mapping[entry.sourceId] = sent.id;
    await saveJson('message-map.json', { target, mapping });
    done.add(entry.sourceId);
    await saveJson('progress.json', { target, sourceIds: [...done] });
    console.log(`Transferred ${done.size}/${expectedCount}`);
  }
  const verified = migratedIds(await readHistory(rest, target), bot.id, mapping);
  if (!entries.every(e => verified.has(e.sourceId))) throw new Error('Final verification failed. Rerun to reconcile using source IDs.');
  console.log(`Verified all ${expectedCount} vouches in the destination. Original messages and counters were not changed.`);
}

if (require.main === module) run().catch(error => {
  console.error(`Transfer stopped: ${error.message}`);
  process.exitCode = 1;
});
module.exports = { parseVouch, collectImages, migratedIds, MARKER, readHistory, saveJson, loadMapping, BACKUP };
