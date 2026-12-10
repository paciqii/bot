const assert = require('node:assert/strict');
const { parseVouch, collectImages, migratedIds, MARKER } = require('./transfer-vouches');
const original = {
  id: '1565918731807227984', timestamp: '2026-10-31T00:41:00Z',
  embeds: [{ description: '# <:acndi:1476592669697507338> ꒰vouch꒱\n\n<a:ccc:1567806881785839746> ︵﹒꒱ **creator**: <@1424058746706985071>\n꒰ ﹒﹒ ۫ ׅ **buyer**: <@1415478250376921088>\n\n︵﹒꒱ **order**: mm2 gwy\n꒰ ﹒﹒ ۫ ׅ **rating**: 10/10\n\n<:acndi:1476592669697507338>꒰ ♡ ꒱ **feedback** ⏤\n꒰Very sweet <:heart:123456789012345678>\nAnd fast! 🥹💕', image: { url: 'https://cdn.discordapp.com/attachments/1/2/proof.png?old=1' } }],
  attachments: [{ filename: 'proof.png', content_type: 'image/png', url: 'https://cdn.discordapp.com/attachments/1/2/proof.png?new=1' }]
};
const parsed = parseVouch(original);
assert.deepEqual([...migratedIds([{ id: 'posted', author: { id: 'bot' }, embeds: [] }], 'bot', { source: 'posted', missing: 'deleted' })], ['source']);
assert.deepEqual([...migratedIds([{ id: 'posted', author: { id: 'other' }, embeds: [] }], 'bot', { source: 'posted' })], []);
assert.equal(parsed.buyerUserId, '1415478250376921088');
assert.equal(parsed.creator.creatorUserId, '1424058746706985071');
assert.equal(parsed.orderType, 'mm2 gwy');
assert.equal(parsed.rating, '10/10');
assert.equal(parsed.feedback, 'Very sweet <:heart:123456789012345678>\nAnd fast! 🥹💕');
assert.equal(parsed.images.length, 1);
const legacy = { ...original, embeds: [{ description: '# new vouch\n**creator:** <@1424058746706985071>\n**buyer:** <@1415478250376921088>\n**order:** necklace\n**rating:** 10\n**feedback:**\n\n> lovely!\n> thank you\n\n<:border:123><:border:123><:border:123>' }], attachments: [] };
assert.equal(parseVouch(legacy).buyerUserId, '1415478250376921088');
assert.equal(parseVouch(legacy).orderType, 'necklace');
assert.equal(parseVouch(legacy).rating, '10');
assert.equal(parseVouch(legacy).feedback, 'lovely!\nthank you');
assert.equal(parseVouch({ content: 'hello' }), null);
assert.throws(() => parseVouch({ id: 'bad', content: 'vouch\ncreator: unknown' }), /Cannot safely parse/);
assert.throws(() => collectImages({ id: 'video', attachments: [{ filename: 'proof.mp4', content_type: 'video/mp4' }] }), /refusing to omit/);
assert.deepEqual([...migratedIds([
  { author: { id: 'bot' }, embeds: [{ footer: { text: `${MARKER}123` } }] },
  { author: { id: 'other' }, embeds: [{ footer: { text: `${MARKER}456` } }] }
], 'bot')], ['123']);
console.log('Passed: original layout, multiline feedback, custom emojis, images, invalid entries, and source-ID deduplication.');
