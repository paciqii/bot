const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
function extract(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1);
  return source.slice(start, source.indexOf('\nfunction ', start + 1));
}
const protectedRoles = ['1570687239820812298', '1567765726087880777', '1567775798859931768', '1570683367999934514'];
const memberRole = '1570687184799793224';
const context = vm.createContext({
  AUTOMOD_EXEMPT_ROLE_IDS: protectedRoles,
  AUTOMOD_RESTRICTED_ROLE_ID: memberRole,
  AUTOMOD_LINK_MEDIA_CHANNEL_ID: 'special',
  CATEGORY_TICKET_PARENT_IDS: new Set(), client: {},
  memberHasAdminRole: () => false,
  isThreadTicketChannel: () => false,
  collectAutomodInspectionText: message => message.content,
  extractUrlsFromText: text => text.includes('https://') ? ['https://example.com'] : [],
  isLikelyImageAttachment: () => true,
  hasAutomodSuspiciousKeyword: text => text.includes('suspicious'),
  isAllowedAutomodUrl: () => false,
  isDiscordInviteUrl: () => false
});
vm.runInContext(`${extract('memberHasAnyAllowedRole')}\n${extract('getRestrictedMediaAutomodViolation')}`, context);
const check = context.getRestrictedMediaAutomodViolation;
function message(roles, channel, image = false) {
  return { member: { roles }, author: { bot: false }, channel: { id: channel },
    content: image ? 'suspicious' : 'https://example.com',
    attachments: new Map(image ? [['image', {}]] : []) };
}
for (const role of protectedRoles) {
  for (const channel of ['special', 'ordinary']) {
    for (const image of [false, true]) {
      assert.equal(check(message([memberRole, role], channel, image)), null);
      const cached = message([], channel, image);
      cached.member.roles = { cache: { size: 2, some: predicate => [memberRole, role].some(id => predicate({ id })) } };
      assert.equal(check(cached), null);
    }
  }
}
for (const channel of ['special', 'ordinary']) {
  assert.ok(check(message([memberRole], channel)));
  assert.ok(check(message([memberRole], channel, true)));
}
assert.ok(check(message(['other'], 'special')));
assert.equal(check(message(['other'], 'ordinary')), null);
console.log('Passed protected-role bypass in both channel types, with cached/raw roles, links/images, and member enforcement.');
