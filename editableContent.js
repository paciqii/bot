const { SERVER_CONFIG } = require("../config/server");

const SERVER_RULES_URL =
  SERVER_CONFIG.guildId && SERVER_CONFIG.channels.rules
    ? `https://discord.com/channels/${SERVER_CONFIG.guildId}/${SERVER_CONFIG.channels.rules}`
    : "";
const SERVER_RULES_LINK = SERVER_RULES_URL ? `[rules](${SERVER_RULES_URL})` : "rules";
const channelMention = (channelId) => (channelId ? `<#${channelId}>` : "*(channel not configured)*");
const roleMention = (roleIds) => {
  const ids = Array.isArray(roleIds) ? roleIds : [roleIds];
  const mentions = ids.filter(Boolean).map((roleId) => `<@&${roleId}>`);
  return mentions.length ? mentions.join(" ") : "@staff";
};
const TICKET_PANEL_INFO_CHANNEL_MENTIONS = SERVER_CONFIG.channels.ticketPanelInfo.map(channelMention);
const THREAD_TICKET_INFO_CHANNEL_MENTIONS = SERVER_CONFIG.channels.threadTicketInfo.map(channelMention);

// Core plain-text content
const MEMBER_WELCOME_DM_TEXT = `
## ꒰<:hmphs:1569877282699608185>꒱ welcome to {guild.name} 

-# <:__:1567791778185347162> ♡⌢﹒looking for adorable ugcs? **shop here!**
-# <:__:1567791778185347162> ♡⌢﹒[ʚɞ﹒﹒dear wishie](<https://www.roblox.com/share/g/114295286>)

-# <:__:1567791778185347162> ♡⌢﹒wear our tag for pic & gif perms, or boost

 <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>
`.trim();

const MEMBER_DIARY_RULES_TEXT = `
# Member Diary Rules <a:dns_bnsify:1477541213384081490>

**Keep it personal, not harmful**
Share your thoughts, feelings, or daily life—but don’t post anything that promotes harm, self-harm, or dangerous behavior.

**No negativity toward others**
Venting is okay, but no calling people out, naming names, or starting drama.

**Respect privacy**
Don’t share private info about yourself or others (addresses, real names, personal details, etc.).

**No harassment or judgment**
Everyone expresses themselves differently—be respectful and don’t criticize someone’s diary entry.

**No spam or trolling**
This isn’t a meme or spam channel—keep posts meaningful.

**Keep it appropriate**
No NSFW, explicit, or overly graphic content.

**Replies (if allowed)**
If replies are on, keep them supportive only—no arguments or debates under someone’s post.

**Triggering content warning**
If your post includes sensitive topics, add a TW (trigger warning) at the top.

**Moderators have final say**
Staff can remove posts that break rules or make others uncomfortable.
`.trim();

const MAIN_TICKET_PANEL_TEXT = `
## ♡ . pick your ticket

[( ˃\` ⩌ ´˂ )](<https://www.roblox.com/share/g/60392526>) first
read ${TICKET_PANEL_INFO_CHANNEL_MENTIONS[0] || channelMention("")} & ${TICKET_PANEL_INFO_CHANNEL_MENTIONS[1] || channelMention("")}

<:bb:1567791873139937322> check info & prices first  
<:aa:1567983559828967535> follow ticket instructions

<:bb:1567791873139937322> eta: **3 days – 1 week**  
<:aa:1567983559828967535> last-minute changes cost extra

<:bb:1567791873139937322> have payment ready  
<:aa:1567983559828967535> fast pass for priority
<:aa:1567983559828967535> no rushing  
<:aa:1567983559828967535> no refunds
<:bb:1567791873139937322> ghosted tickets close

<:bb:1567791873139937322> vouching is required

 <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>
`.trim();

const THREAD_TICKET_PANEL_TEXT = `
<:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338>﹒︶︶﹒ <:dns_bow_bnsify:1480915298293911593><:dns_bow_bnsify:1480915304661123145>
<:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338>**before ordering ﹒ ♡
<:dns_bnsify:1476592669697507338> ♡ Come payment ready.**


<:dns_bnsify:1476592669697507338> ♡ **__FILL OUT THE TOS AND ORDER FORM OR YOU WILL BE IGNORED__**

<:dns_bnsify:1476592669697507338> ♡ Be clear and specific with your request.

<:dns_bnsify:1476592669697507338> ♡ I reserve the right to decline any order.

<:dns_bnsify:1476592669697507338> <:dns_bnsify:1476592669697507338> <:dns_bnsify:1476592669697507338> <:dns_bnsify:1476592669697507338>﹉﹉﹉୨♡୧﹉﹉﹉

<:dns_bnsify:1476592669697507338>♡ do no ghost your ticket / troll
<:dns_bnsify:1476592669697507338> ⁞ only open if you’re a serious buyer

<:dns_bnsify:1476592669697507338> ♡ be respectful do not rush me
<:dns_bnsify:1476592669697507338> ⁞ me or my helpers will reply when we get the time

<:dns_bnsify:1476592669697507338> <:dns_bnsify:1476592669697507338> <:dns_bnsify:1476592669697507338> <:dns_bnsify:1476592669697507338>﹉﹉﹉୨♡୧﹉﹉﹉

<:dns_bnsify:1476592669697507338><:clingfy_dns:1482537817035768043> look at
<:clingfy_dns:1476589815028777102> ${THREAD_TICKET_INFO_CHANNEL_MENTIONS[0] || channelMention("")} <:clingfy_dns:1480928820637859970> ${THREAD_TICKET_INFO_CHANNEL_MENTIONS[1] || channelMention("")} <:clingfy_dns:1480928820637859970>${THREAD_TICKET_INFO_CHANNEL_MENTIONS[2] || channelMention("")}
before opening a ticket

${THREAD_TICKET_INFO_CHANNEL_MENTIONS[3] || channelMention("")}
${THREAD_TICKET_INFO_CHANNEL_MENTIONS[4] || channelMention("")}
${THREAD_TICKET_INFO_CHANNEL_MENTIONS[5] || channelMention("")}
`.trim();

const NEW_ORDER_TEXT = `
<:nwerdi_dns:1476592669697507338> ♡ ⌢　 <a:nwerdi_dns:1476620175209140405><a:nwerdi_dns:1476620206469287981>
**new order ㆍ ⸝⸝**


<:nwerdi_dns:1476592669697507338> ୧﹒ thank you so much for your order!
<:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338> ⁞ please make sure you know exactly what you want before ordering ♡

<:nwerdi_dns:1476592669697507338> ୧﹒gentle reminder
<:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338> ⁞ please don’t rush or spam ping — thank you for being patient while I respond to tickets

꒰ ୨୧ ─ ・┈ ・ ─ ・┈ ─ ・┈ ─ ・┈ ꒱꒱
`.trim();

const FASTPASS_OPTIONS_TEXT = `
## ꒰fastpass options꒱ <:hmphs:1569831472909525162><:hmphs:1569831509731442720>

<a:ccc:1567806881785839746> ︵﹒꒱ <:bb:1567791873139937322> **fastpass**: +$10
꒰ ﹒﹒ ۫ ׅ <:aa:1567983559828967535> **delivery**: 
-# ꒰ ﹒Move your order to the front of the queue with expedited 24-hour priority delivery (subject to availability).

<a:ccc:1567806881785839746> ︵﹒꒱ <:bb:1567791873139937322> **priority pass**: +$5
꒰ ﹒﹒ ۫ ׅ <:aa:1567983559828967535> **delivery**: 
-# ꒰ ﹒Skip the regular order queue and receive priority processing while keeping the standard delivery timeframe.

<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>
`.trim();

const SUPPORT_TICKET_WELCOME_TEXT = `
<:nwerdi_dns:1476592669697507338> ♡ ⌢　 <a:nwerdi_dns:1476620175209140405><a:nwerdi_dns:1476620206469287981>
**support ticket ㆍ ⸝⸝**


<:nwerdi_dns:1476592669697507338> ୧﹒ thank you for opening a support ticket!
<:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338> ⁞ please explain the issue clearly so we can help faster ♡

<:nwerdi_dns:1476592669697507338> ୧﹒helpful info
<:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338> ⁞ include screenshots, proof, usernames, and what happened if you can

<:nwerdi_dns:1476592669697507338> ୧﹒gentle reminder
<:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338> ⁞ please don’t rush or spam ping — thank you for being patient while I respond to tickets

꒰ ୨୧ ─ ・┈ ・ ─ ・┈ ─ ・┈ ─ ・┈ ꒱꒱
`.trim();

const TICKET_TOS_ACCEPTED_MARKER = "Successfully accepted the TOS";

const TICKET_TOS_TEXT = `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720>

<:aa:1573008134232998018> staff will be with you soon!
<:aa:1573008134232998018> please read channels:

**꒰꒰﹒<#1567811575593570335>**
**꒰꒰﹒<#1567812340752326747>**
**꒰꒰﹒<#1567811632636100668>**

꒰ . . no rushing or refunds
<:aa:1567983559828967535> have payment ready!
<:aa:1567983559828967535> tickets close otherwise.
`.trim();

const TICKET_ACCEPT_REMINDER_TEXT = `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰ <a:ccc:1567806881785839746>  __ 𝗍𝗂ᥴ𝗄ᥱ𝗍  𝗋ᥱ𝗆𝗂ᥒძᥱ𝗋! __ 

-# ꒰  <:hmphs:1570317847765319690> click **accept** to open your ticket
-# <:hmphs:1569830123329429596>  otherwise your msg wont send!
               ﹒    ﹒    ﹒    ﹒    ﹒    ﹒  ﹒
`.trim();

const TICKET_ACCEPTED_START_PROMPTS = Object.freeze({
  ugc_services: `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰ <a:ccc:1567806881785839746>  __  hιι {user.mention} ! __ 
-# <:__:1567791778185347162>꒰   thαnk you for opening α ticket
-# <:__:1567791778185347162> <:aa:1567791793758535731>  type **-comm** to get started <:aa:1567791793758535731>  
_ _ <:__:1567791778185347162>  ﹒    ﹒    ﹒    ﹒     ﹒    ﹒    ﹒
`.trim(),
  discord_services: `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰ <a:ccc:1567806881785839746>  __  hιι {user.mention} ! __ 
-# <:__:1567791778185347162>꒰   thαnk you for opening α ticket
-# <:__:1567791778185347162> <:aa:1567791793758535731>  type **-shop** to get started <:aa:1567791793758535731>  
_ _ <:__:1567791778185347162>  ﹒    ﹒    ﹒    ﹒     ﹒    ﹒    ﹒
`.trim(),
  goodies_support: `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰ <a:ccc:1567806881785839746>  __  hιι {user.mention} ! __ 
-# <:__:1567791778185347162>꒰   thαnk you for opening α ticket
-# <:__:1567791778185347162> <:aa:1567791793758535731>  type **-support** to get started <:aa:1567791793758535731>  
_ _ <:__:1567791778185347162>  ﹒    ﹒    ﹒    ﹒     ﹒    ﹒    ﹒
`.trim()
});

const TICKET_STATUS_SCHEDULE_PANEL_TEXT = `
# ❥・♡ order status 

<:dnscndi:1495536154848792748> ‿・**OPEN** — orders accepted ♡
<:dnscndi:1495536154848792748> ‿・**BUSY** — working through queue
<:dnscndi:1495536154848792748> ‿・**CLOSED** — no new orders

# <:dnscndi:1476592669697507338> <:dnscndi:1540791043564503100> **queue info** 

˚﹒⌢ <:dnscndi:1540922223982813284>**queue** · complex orders may take longer
˚﹒⌢ <:dnscndi:1540922223982813284>**fastpass** · priority processing 

# <:dnscndi:1476592669697507338> <:dnscndi:1540791043564503100> **remember** 

˚﹒⌢ <:dnscndi:1540922223982813284>**no spam** · use the order form
˚﹒⌢ <:dnscndi:1540922223982813284>have **refs + budget** ready
˚﹒⌢ <:dnscndi:1540922223982813284>status + times may change ♡
`.trim();

const TICKET_STATUS_PANEL_TEXT = (creatorRows) => {
  const rows = Array.isArray(creatorRows) ? creatorRows : [];
  const safeRows = rows.length
    ? rows
    : [{ label: "Creator", status: "Accepting Orders", claimedCount: 0 }];
  const creatorSections = safeRows
    .map(
      (creator) => `˖ ♡  **${creator.label}'s status**
❥・ **Status**: ${creator.status}
╰・ **Updates**: #${creator.claimedCount}`
    )
    .join("\n\n");

  return `
# ♡‿・work status﹒⌒⌒
<:dnscndi:1476592669697507338> 
${creatorSections}
`.trim();
};

// Compatibility text only; `-comm` now sends its selected dropdown layout instead.
const UGC_SERVICES_FORM_TEXT = "Use `-comm` to choose your order layout.";

const COMS_SERVICES_MENU_TEXT = `
<:hawh:1570632825378443335> . **pick your commissions** . .
<:__:1567791778185347162> 
<:bb:1567791873139937322> ．ugc necklaces -﹒
<:bb:1567791873139937322> ．ugc accessories -﹒

<:bb:1567791873139937322> ．outfit maps -﹒

<:bb:1567791873139937322> ．ui wheels -﹒
<:bb:1567791873139937322> ．cursors -﹒
<:bb:1567791873139937322> ．playerlists -﹒

<:bb:1567791873139937322> ．icons -﹒
<:bb:1567791873139937322> ．banners -﹒
<:bb:1567791873139937322> ．logos -﹒
<:bb:1567791873139937322> ．dividers -﹒

<:bb:1567791873139937322> ．server setups -﹒
<:bb:1567791873139937322> ．website setups -﹒
`.trim();

// Edit these labels, descriptions, and emojis to customize the `-comm` dropdown.
const COMS_SERVICE_OPTIONS = Object.freeze([
  { label: "◞ necklaces. . ︶ ୨ৎ ࣪ ·", value: "necklace", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ ugcs. . ︶ ୨ৎ ࣪ ·", value: "roblox_ugc", description: "", emoji: "<:hmphs:1570317908138135603>" },
  { label: "◞ outfit maps. . ︶ ୨ৎ ࣪ ·", value: "custom_outfit_map", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ emote wheels. . ︶ ୨ৎ ࣪ ·", value: "emote_wheel", description: "", emoji: "<:hmphs:1570317908138135603>" },
  { label: "◞ cursors. . ︶ ୨ৎ ࣪ ·", value: "cursor", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ playerlists. . ︶ ୨ৎ ࣪ ·", value: "playerlist", description: "", emoji: "<:hmphs:1570317908138135603>" },
  { label: "◞ icons / banners. . ︶ ୨ৎ ࣪ ·", value: "icon_banner", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ logos / dividers. . ︶ ୨ৎ ࣪ ·", value: "logo_divider", description: "", emoji: "<:hmphs:1570317908138135603>" },
  { label: "◞ servers setups. . ︶ ୨ৎ ࣪ ·", value: "server_setup", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ website setups. . ︶ ୨ৎ ࣪ ·", value: "website_setup", description: "", emoji: "<:hmphs:1570317908138135603>" }
]);

// Replace each placeholder below with its full copyable order layout.
const LEGACY_COMS_SERVICE_LAYOUTS = Object.freeze({
  accessories: `
<:ADNS:1476592669697507338>
𓂋　accessory order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒roblox username:
-# ♡⌢﹒accessory type:
-# ♡⌢﹒quantity:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒concept / idea:
-# ♡⌢﹒colors / theme:
-# ♡⌢﹒reference images:
-# ♡⌢﹒special details / charms:
 

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒upload needed?:
-# ♡⌢﹒fastpass needed?:
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`,
  necklaces: `<:ADNS:1476592669697507338>
𓂋　necklace order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒roblox username:
-# ♡⌢﹒text / name on necklace:
-# ♡⌢﹒letter style / font:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒main colors:
-# ♡⌢﹒pattern / theme:
-# ♡⌢﹒charms (if any):
-# ♡⌢﹒reference images:
 

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒upload needed?:
-# ♡⌢﹒fastpass needed?:
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`,
  logos_wms: `<:ADNS:1476592669697507338>
𓂋　logo / watermark order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒username / brand name:
-# ♡⌢﹒logo or watermark:
-# ♡⌢﹒text to include:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒style / aesthetic:
-# ♡⌢﹒color palette:
-# ♡⌢﹒symbols / decorations:
-# ♡⌢﹒reference images:

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒fastpass needed?:
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`,
  icons_banners: `<:ADNS:1476592669697507338>
𓂋　server graphics order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒graphic type (icon / banner / both):
-# ♡⌢﹒text / initials to include:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒theme / aesthetic:
-# ♡⌢﹒color palette:
-# ♡⌢﹒characters / images / symbols:
-# ♡⌢﹒style (simple, detailed, etc.):
-# ♡⌢﹒animations (if applicable):
-# ♡⌢﹒reference images:

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒payment method:
-# ♡⌢﹒fastpass needed?:
<:ADNS:1476592669697507338>`,
  live_layouts: `<:ADNS:1476592669697507338>
𓂋　live layout order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒username:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒theme / aesthetic:
-# ♡⌢﹒color palette:
-# ♡⌢﹒text to include:
-# ♡⌢﹒socials / usernames to display:
-# ♡⌢﹒reference images:

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒payment method:
-# ♡⌢﹒fastpass needed?:
<:ADNS:1476592669697507338>`,
  cursors: `<:ADNS:1476592669697507338>
𓂋　cursor order form　 <:CDNS:1557904406962380911>    
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒quantity:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒theme / character:
-# ♡⌢﹒colors:
-# ♡⌢﹒cursor states needed:
-# ♡⌢﹒size / style:
-# ♡⌢﹒reference images:

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒payment method:
-# ♡⌢﹒fastpass needed?:
<:ADNS:1476592669697507338>`,
  player_lists: `<:ADNS:1476592669697507338>
𓂋　player list order form　 <:CDNS:1557904406962380911>   
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒username:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒theme / aesthetic:
-# ♡⌢﹒color palette:
-# ♡⌢﹒fonts / text style:
-# ♡⌢﹒icons / decorations:
-# ♡⌢﹒features to include:
-# ♡⌢﹒reference images:

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒payment method:
-# ♡⌢﹒fastpass needed?:
<:ADNS:1476592669697507338>`,
  ui_wheels: `<:ADNS:1476592669697507338>
𓂋　UI wheel order form　 <:CDNS:1557904406962380911>  
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒username

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒theme / aesthetic:
-# ♡⌢﹒colors:
-# ♡⌢﹒icons / labels:
-# ♡⌢﹒reference images:

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒payment method:
-# ♡⌢﹒fastpass needed?:
<:ADNS:1476592669697507338>`,
  outfit_games: `<:ADNS:1476592669697507338>
𓂋　outfit game order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒game name / concept:
-# ♡⌢﹒number of outfits:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒game theme / aesthetic:
-# ♡⌢﹒script / features needed:
-# ♡⌢﹒references / inspiration:
-# ♡⌢﹒extra details:

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒payment method:
-# ♡⌢﹒fastpass needed?:
<:ADNS:1476592669697507338>`,
  adm_build: `<:ADNS:1476592669697507338>
𓂋　adopt me build order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒roblox username:
-# ♡⌢﹒house / plot type:
-# ♡⌢﹒build theme:

-# <:BDNS:1546378071001669633>．**build details**
-# ♡⌢﹒rooms / areas to decorate:
-# ♡⌢﹒color palette:
-# ♡⌢﹒reference images:

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒payment method:
-# ♡⌢﹒fastpass needed?:
<:ADNS:1476592669697507338>`,
  adm_furniture: `<:ADNS:1476592669697507338>
𓂋　adopt me furniture order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒roblox username:
-# ♡⌢﹒furniture / item type:
-# ♡⌢﹒quantity:

-# <:BDNS:1546378071001669633>．**design details**
-# ♡⌢﹒theme / aesthetic:
-# ♡⌢﹒colors:
-# ♡⌢﹒size / placement:
-# ♡⌢﹒reference images:

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒payment method:
-# ♡⌢﹒fastpass needed?:
<:ADNS:1476592669697507338>`,
  game_outfit_promo: `<:ADNS:1476592669697507338>
𓂋　game outfit promo order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒game link:
-# ♡⌢﹒number of outfits:
-# ♡⌢﹒outfit links / IDs:

-# <:BDNS:1546378071001669633>．**promo details**
-# ♡⌢﹒video style / concept:
-# ♡⌢﹒text / captions:
-# ♡⌢﹒preferred order of outfits:
-# ♡⌢﹒reference video (optional):

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒price: 100 rbx per outfit
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`,
  personal_outfit_promo: `<:ADNS:1476592669697507338>
𓂋　personal outfit promo order form　 <:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒roblox username:
-# ♡⌢﹒outfit links / IDs:
-# ♡⌢﹒number of outfits:

-# <:BDNS:1546378071001669633>．**promo details**
-# ♡⌢﹒video style / concept:
-# ♡⌢﹒text / captions:
-# ♡⌢﹒preferred order of outfits:
-# ♡⌢﹒reference video (optional):

-# <:BDNS:1546378071001669633>．**payment**
-# ♡⌢﹒price: 80 rbx per outfit
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`
});

// Purchase tickets use the dropdown-specific layouts below rather than one fixed form.
const DISCORD_SERVICES_FORM_TEXT = "Use `-shop` to choose your order layout.";
const GOODIES_SUPPORT_FORM_TEXT = "Use `-support` to choose your order layout.";

const SUPPORT_SERVICES_MENU_TEXT = `
<:hawh:1570632825378443335> .**pick your support** . .
<:__:1567791778185347162> 
<:bb:1567791873139937322> ．reports -﹒

<:bb:1567791873139937322> ．order issues -﹒
<:bb:1567791873139937322> ．booster perks -﹒

<:bb:1567791873139937322> ．asset packs -﹒
<:bb:1567791873139937322> ．giveaways -﹒
`.trim();

// Edit these labels, descriptions, and emojis to customize the `-support` dropdown.
const SUPPORT_SERVICE_OPTIONS = Object.freeze([
  { label: "◞ ° asset pack . .", value: "asset_pack", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ ° report . .", value: "report", description: "", emoji: "<:hmphs:1570317908138135603>" },
  { label: "◞ ° order issue . .", value: "order_issue", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ ° booster perks . .", value: "booster_perks", description: "", emoji: "<:hmphs:1570317908138135603>" },
  { label: "◞ ° giveaways . .", value: "giveaways", description: "", emoji: "<:hmphs:1570317847765319690>" }
]);

const LEGACY_SUPPORT_SERVICE_LAYOUTS = Object.freeze({
  asset_pack: `<:ADNS:1476592669697507338>
𓂋　asset pack order form　<:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒discord username:
-# ♡⌢﹒discord user id:

-# <:BDNS:1546378071001669633>．**asset pack details**
-# ♡⌢﹒asset pack name / type:
-# ♡⌢﹒quantity:
-# ♡⌢﹒intended use:
-# ♡⌢﹒associated accounts:

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`,
  reports: `<:ADNS:1476592669697507338>
𓂋　report form　<:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>
-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒discord username:
-# ♡⌢﹒discord user id:

-# <:BDNS:1546378071001669633>．**report details**
-# ♡⌢﹒report type:
-# ♡⌢﹒user / server being reported:
-# ♡⌢﹒user id / server link:
-# ♡⌢﹒reason for report:
-# ♡⌢﹒evidence / screenshots:

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒additional information:
<:ADNS:1476592669697507338>`,
  booster_perks: `<:ADNS:1476592669697507338>
𓂋　booster perks form　<:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>
-# <:BDNS:1546378071001669633>．**available perks**
-# ♡⌢﹒10% off all commissions
-# ♡⌢﹒exclusive custom role
-# ♡⌢﹒custom autoresponder
-# ♡⌢﹒access to booster-only giveaways

-# <:BDNS:1546378071001669633>．**claim your perks**
-# <:CDNS:1557904373345030306> do you want a custom role?
-# <:CcDNS:1552855118242914365> use \`.custom role\` to request one
-# <:CDNS:1557904373345030306> do you want a custom autoresponder?
-# <:CcDNS:1552855118242914365> use \`.custom autoresponder\` to request one

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒additional requests:
<:ADNS:1476592669697507338>`
});

// Paste each `-support` layout between its backticks.
const SUPPORT_SERVICE_LAYOUTS = Object.freeze({
  // Paste your giveaways layout between these backticks.
  giveaways: `## . . ° giveaway entry form <:aa:1567791819390062735>

♡﹒**your details**
꒰ ﹒roblox / discord username:
꒰ ﹒giveaway you're entering:

♡﹒**entry requirements**
꒰ ﹒requirements completed?
꒰ ﹒screenshots / proof:

♡﹒**little extras**
-# ꒰ ﹒please make sure all entry requirements are completed before submitting! ♡
  `,
  asset_pack: `## . . ° asset pack form <:aa:1567791819390062735>

♡﹒**discord information**
꒰ ﹒discord username:
꒰ ﹒discord user ID:

♡﹒**server information**
꒰ ﹒permt server link:
꒰ ﹒server ID:

♡﹒**roblox information**
꒰ ﹒roblox username:
꒰ ﹒roblox user ID:
꒰ ﹒roblox group link:
  `,
  report: `## . . ° report form <:aa:1567791819390062735>

♡﹒**who's in trouble?**
꒰ ﹒user / member being reported:
꒰ ﹒discord user ID:

♡﹒**what happened?**
꒰ ﹒reason for reporting:
꒰ ﹒proof / screenshots:

♡﹒**little extras**
꒰ ﹒anything else we should know?
-#  ꒰ ﹒
  `,
  order_issue: `## . . ° order issue form <:aa:1567791819390062735>

♡﹒**your order**
꒰ ﹒roblox / discord username:
꒰ ﹒order item(s):

♡﹒**what's wrong?**
꒰ ﹒issue / problem:
꒰ ﹒screenshots / proof:

♡﹒**little extras**
꒰ ﹒anything else we should know?
-# ꒰ ﹒
  `,
  booster_perks: `
  ## . . ° booster perks claim form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Discord username:
꒰ ﹒Roblox username:
꒰ ﹒Roblox profile link:

♡﹒**booster information**
꒰ ﹒proof of server boost:
꒰ ﹒date you boosted:

♡﹒**perks selection**
꒰ ﹒Perk(s) claiming:
  `
});

// Paste each `-comm` order layout between its backticks.
const COMS_SERVICE_LAYOUTS = Object.freeze({
  necklace: `## . . ° necklace order <:aa:1567791819390062735>

**꒰ customer information**
꒰ ﹒roblox username:
꒰ ﹒necklace name:

**꒰ necklace design**
꒰ ﹒necklace style / theme:
꒰ ﹒main colors / palette:
꒰ ﹒bead types / patterns:
꒰ ﹒charms / decorations:
꒰ ﹒personalized text / letters:
꒰ ﹒additional details:
꒰ ﹒reference images:

**꒰ order details**
꒰ ﹒quantity:
꒰ ﹒upload required?:
꒰ ﹒fastpass required?:
  `,
  roblox_ugc: `## . . ° roblox UGC <:aa:1567791819390062735>

꒰ ﹒roblox username:
꒰ ﹒what do you want made?:

꒰ ﹒design / theme:
꒰ ﹒colors:
꒰ ﹒extra details:
꒰ ﹒reference pictures:
꒰ ﹒quantity:

꒰ ﹒upload needed?:
꒰ ﹒fastpass needed?:
  `,
  custom_outfit_map: `## . . ° custom outfit map <:aa:1567791819390062735>

꒰ ﹒roblox username:
꒰ ﹒map size / number of stands:
꒰ ﹒map concept / layout idea:
꒰ ﹒preferred colors / theme:

꒰ ﹒detail level: 
꒰ ﹒custom features wanted:
꒰ ﹒signs / labels / text:

꒰ ﹒scripts wanted:
꒰ ﹒reference pictures / examples:
  `,
  emote_wheel: `## . . ° emote wheel form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Roblox username:

♡﹒**design details**
꒰ ﹒Theme / aesthetic:
꒰ ﹒Preferred colors:
꒰ ﹒Emote wheel style:
꒰ ﹒Reference pictures:

♡﹒**confirmation**
꒰ ﹒Fast Pass / Rush needed?:
  `,
  cursor: `## . . ° cursor order form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Roblox username:

♡﹒**design details**
꒰ ﹒Theme / aesthetic:
꒰ ﹒Preferred colors:
꒰ ﹒Cursor details / decorations:
꒰ ﹒Reference pictures:

♡﹒**confirmation**
꒰ ﹒Fast Pass / Rush needed?:
  `,
  playerlist: `## . . ° playerlist order form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Roblox username:

♡﹒**design details**
꒰ ﹒Theme / aesthetic:
꒰ ﹒Preferred colors:
꒰ ﹒Icons / details / decorations:
꒰ ﹒Reference pictures:

♡﹒**confirmation**
꒰ ﹒Fast Pass / Rush needed?:
  `,
  icon_banner: `## . . ° icon / banner order form <:aa:1567791819390062735>

♡﹒**basic information**  
꒰ ﹒Roblox username:  
꒰ ﹒Order type: (icon / banner / both)  
꒰ ﹒Text / username to include:

♡﹒**design details**  
꒰ ﹒Theme / aesthetic:  
꒰ ﹒Preferred colors:  
꒰ ﹒Character / avatar:  
꒰ ﹒Style / layout:  
꒰ ﹒Icons / details / decorations:  
꒰ ﹒Reference pictures:

♡﹒**confirmation**  
꒰ ﹒Fast Pass / Rush needed?:
  `,
  logo_divider: `## . . ° logo / divider order form <:aa:1567791819390062735>

♡﹒**basic information**  
꒰ ﹒Roblox username:  
꒰ ﹒Order type: (logo / divder / both)  
꒰ ﹒Text / username to include:

♡﹒**design details**  
꒰ ﹒Theme / aesthetic:  
꒰ ﹒Preferred colors:  
꒰ ﹒Character / avatar:  
꒰ ﹒Style / layout:  
꒰ ﹒Icons / details / decorations:  
꒰ ﹒Reference pictures:

♡﹒**confirmation**  
꒰ ﹒Fast Pass / Rush needed?:
  `,
  server_setup: `
  ## . . ° server setup order form <:aa:1567791819390062735>

♡﹒**basic information**  
꒰ ﹒Server name:  
꒰ ﹒Server invite:  
꒰ ﹒Server purpose / topic:  

♡﹒**setup details**  
꒰ ﹒Theme / aesthetic:  
꒰ ﹒Preferred colors:  
꒰ ﹒Channel categories needed:  
꒰ ﹒Roles / permissions needed:  
꒰ ﹒Bots / automations:  
꒰ ﹒Special features / details:  
꒰ ﹒Reference servers:

♡﹒**confirmation**  
꒰ ﹒Full setup / partial setup?:  
꒰ ﹒Fast Pass / Rush needed?:`,
  website_setup: `## . . ° website setup order form <:aa:1567791819390062735>

♡﹒**basic information**  
꒰ ﹒Website name:  
꒰ ﹒Website purpose:  
꒰ ﹒Website platform:  
꒰ ﹒Existing website link (if any):

♡﹒**design details**  
꒰ ﹒Theme / aesthetic:  
꒰ ﹒Preferred colors:  
꒰ ﹒Pages / sections needed:  
꒰ ﹒Features / functions needed:  
꒰ ﹒Text / information to include:  
꒰ ﹒Images / graphics needed:  
꒰ ﹒Reference websites:

♡﹒**confirmation**  
꒰ ﹒Fast Pass / Rush needed?:
  `
});

const ORDER_FORM_COPY_PROMPT_TEXT = `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰<a:ccc:1567806888480083978>  __order layout__ 
<:aa:1567791793758535731>．copy, fill out, and separate answers by line!
`.trim();

const DISCORD_SERVICES_MENU_TEXT = `
<:hawh:1570632825378443335> .** pick your purchases** . .
<:__:1567791778185347162> 
<:bb:1567791873139937322> ．robux -﹒

<:bb:1567791873139937322> ．game items -﹒
<:bb:1567791873139937322> ．roblox limiteds -﹒

<:bb:1567791873139937322> ．accounts -﹒
<:bb:1567791873139937322> ．discord products -﹒
`.trim();

const LEGACY_DISCORD_SERVICE_LAYOUTS = Object.freeze({
  decor: `
blank
`.trim(),
  nitro: `
blank
`.trim(),
  boosts: `
blank
`.trim()
});

// Edit these labels, descriptions, and emojis to customize the `-shop` dropdown.
const DISCORD_SERVICE_OPTIONS = Object.freeze([
  { label: "◞ ° nitro . .", value: "nitro", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ ° server boosts . .", value: "server_boosts", description: "", emoji: "<:hmphs:1570317908138135603>" },
  { label: "◞ ° decor . .", value: "deco", description: "", emoji: "<:hmphs:1570317847765319690>" },
  { label: "◞ ° robux . .", value: "robux", description: "", emoji: "<:hmphs:1570317908138135603>" },
  { label: "◞ ° roblox limiteds . .", value: "roblox_limiteds", description: "", emoji: "<:hmphs:1570317847765319690>" }
]);

const LEGACY_DISCORD_SERVICE_LAYOUTS_V2 = Object.freeze({
  nitro: `<:ADNS:1476592669697507338>
𓂋　nitro services order form　<:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒discord username:
-# ♡⌢﹒discord user id:

-# <:BDNS:1546378071001669633>．**service details**
-# ♡⌢﹒nitro plan / duration:

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒quantity:
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`,
  deco: `<:ADNS:1476592669697507338>
𓂋　deco services order form　<:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒discord username:
-# ♡⌢﹒discord user id:

-# <:BDNS:1546378071001669633>．**service details**
-# ♡⌢﹒deco item / style:

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒quantity:
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`,
  boosts: `<:ADNS:1476592669697507338>
𓂋　boost services order form　<:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒discord username:
-# ♡⌢﹒discord user id:

-# <:BDNS:1546378071001669633>．**service details**
-# ♡⌢﹒boost amount / duration:

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒payment method:
<:ADNS:1476592669697507338>`,
  server_setup: `<:ADNS:1476592669697507338>
𓂋　server setup order form　<:CDNS:1557904406962380911>
<:ADNS:1476592669697507338>

-# <:BDNS:1546378071001669633>．**basic info**
-# ♡⌢﹒discord username:
-# ♡⌢﹒discord user id:
-# ♡⌢﹒server name / link:

-# <:BDNS:1546378071001669633>．**setup details**
-# ♡⌢﹒server theme / aesthetic:
-# ♡⌢﹒server type / purpose:
-# ♡⌢﹒channels / categories needed:
-# ♡⌢﹒roles / permissions needed:
-# ♡⌢﹒bots / extra features:
-# ♡⌢﹒references / inspiration:

-# <:BDNS:1546378071001669633>．**extra**
-# ♡⌢﹒payment method:
-# ♡⌢﹒additional requests:
<:ADNS:1476592669697507338>`
});

// Paste each `-shop` order layout between its backticks.
const DISCORD_SERVICE_LAYOUTS = Object.freeze({
  nitro: `## . . ° nitro order form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Discord username:
꒰ ﹒Nitro plan:
꒰ ﹒Nitro duration:

♡﹒**confirmation**
꒰ ﹒Payment method:
  `,
  server_boosts: `## . . ° server boosts order form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Discord username:
꒰ ﹒Server name:
꒰ ﹒Server invite link:

♡﹒**boost details**
꒰ ﹒Number of boosts:
꒰ ﹒Boost duration:
꒰ ﹒Target server level (if any):

♡﹒**confirmation**
꒰ ﹒Payment method:
  `,
  deco: `## . . ° deco order form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Discord username:
꒰ ﹒Decoration type (avatar / profile):
꒰ ﹒Server invite / profile link:

♡﹒**confirmation**
꒰ ﹒Payment method:
  `,
  robux: `## . . ° robux order form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Roblox username:
꒰ ﹒Roblox profile link:

♡﹒**order details**
꒰ ﹒Robux amount:
꒰ ﹒Preferred delivery method:
꒰ ﹒gamepass/shirt link:

♡﹒**confirmation**
꒰ ﹒Payment method:
꒰ ﹒Additional requests:
  `,
  roblox_limiteds: `## . . ° roblox limiteds order form <:aa:1567791819390062735>

♡﹒**basic information**
꒰ ﹒Roblox username:
꒰ ﹒Roblox profile link:

♡﹒**order details**
꒰ ﹒Limited item(s) wanted:

♡﹒**confirmation**
꒰ ﹒Payment method:
  `
});

const REVISION_PREVIEW_EMBED_TEXT = ({ user, order }) => `
## ꒰<:hmphs:1570317847765319690>꒱ preview ready!

-# <:acndi:1476592669697507338> ♡⌢﹒member : **${user}**
-# <:acndi:1476592669697507338> ♡⌢﹒order : **${order}**
-# <:acndi:1476592669697507338> ♡⌢﹒status : **awaiting review**

-# ♡⌢﹒**please read carefully!**
-# ♡⌢﹒your order preview is ready to review! please check all details carefully and make sure everything is correct. if you need any changes, send all requested revisions in one message and type \`.revision\` to submit them. once everything looks good, please approve your preview so we can continue with your order!

<:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>
`.trim();

const REVISION_REQUEST_TEXT = `
## ꒰<:hmphs:1570317847765319690>꒱ revision request form!

-# <:acndi:1476592669697507338> ♡⌢﹒**revision details**
-# ♡⌢﹒item to be revised:
-# ♡⌢﹒requested changes:
-# ♡⌢﹒new references / images:
-# ♡⌢﹒details to keep unchanged:

-# <:acndi:1476592669697507338> ♡⌢﹒**additional information**
-# ♡⌢﹒extra notes:
-# ♡⌢﹒anything else to mention:

<:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>
`.trim();

const TICKET_INTENT_PROMPT_TEXT = `# ୧﹒please tell us exactly what you’re looking for!
<a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798>

⁞ incomplete requests may be ignored ♡
⁞ include clear details like style, theme, colors, etc.
⁞ you **must** include the word “UGC” or “item” in your message these are trigger words that will bring up the order form`;

const TICKET_FORM_FILL_PROMPT_TEXT = `## Please __**COPY**__ and fill out the form and send it back to us.`;

const TICKET_COMPLIANCE_TEXT = `
_ _
-# _ _                 注文   *thank you for ordering!*
please wait for someone to finish your order
_ _
> -# _ _         <:dns_nwerdi:1480928818041458792> ${roleMention(SERVER_CONFIG.roles.ticketAlertIds)} <a:dnsnwerdi:1498919156253458474>
`.trim();

const UGC_FORM_MARKERS = [
  /ugc\s*form/i,
  /your\s*username/i,
  /commission\s*type/i,
  /theme\/?style/i,
  /colors\s*:/i,
  /references/i,
  /buying\s*fp\s*&?\s*upload/i
];

const UGC_FORM_TEXT = `
<:nwerdi_dns:1476592669697507338>﹒<:dns_nwerdi:1494800114995167412>   ︵ **ugc form** <:000:1480915559691452607><:000:1480915567744520273> 


<:dns_nwerdi:1476589571763470359>  **Roblox username:˖ **:
 <:nwerdi_dns:1476592669697507338> <:nwerdi_dns:1476590388021297206> **commission type:**:
<a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305><a:dns_nwerdi:1476477388148703305>
<:dns_nwerdi:1493794114427289670>__details:__
-#  <:nwerdi_dns:1476592669697507338>Text/name:
-#  <:nwerdi_dns:1476592669697507338>Style/Theme:
-# <:nwerdi_dns:1476592669697507338>References:
-# <:nwerdi_dns:1476592669697507338>fonts/charms

<:dns_nwerdi:1493794114427289670>  __colors__
-#  <:nwerdi_dns:1476592669697507338> main color
-# <:nwerdi_dns:1476592669697507338> shading/secondary colors

<a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798>
<:nwerdi_dns:1476477578184495167> <:nwerdi_dns:1476592669697507338> payment method 
<:nwerdi_dns:1476477578184495167><:nwerdi_dns:1476592669697507338>are u buying fp & upload? 



<:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_bow_bnsify:1486960407414308925>
`.trim();

const PAYMENT_AGREEMENT_TEXT = `
<:nwerdi_dns:1476592669697507338> **payment agreement** <:nwerdi_dns:1476590898363109429>

♡ payment before work starts
⁞ <:dns_nwerdi:1480928820637859970> no scams/bypassing = ban

♡ you cover all taxes/fees
⁞ <:dns_nwerdi:1480928820637859970> F&F only (no G&S)

♡ don’t label payment what it’s for
⁞ <:dns_nwerdi:1480928820637859970> use “food” or “gift”

♡ send correct amount first time
⁞ <:dns_nwerdi:1480928820637859970> no refunds if rules aren’t followed

**use buttons below to pick payment option**
`.trim();

const PAYMENT_ORDER_WAIT_TEXT = `
_ _
-# _ _                 注文   *thank you for ordering!*
please wait for someone to finish your order
_ _
> -# _ _         <:dns_nwerdi:1480928818041458792> ${roleMention(SERVER_CONFIG.roles.ticketAlertIds)} <a:dnsnwerdi:1498919156253458474>
`.trim();

const PAYMENT_METHOD_CONFIG = {
  paypal: {
    label: "◞ ° paypal . .",
    short: "PAYPAL",
    pickerEmoji: "<:adns_PP:1551307373141037238>",
    instructions: "Use `/payment set` inside the claimed ticket for the selected creator's PayPal details."
  },
  cashapp: {
    label: "◞ ° cashapp . .",
    short: "CASHAPP",
    pickerEmoji: "<:ddnsCA:1567792031898673242>",
    instructions: "Use `/payment set` inside the claimed ticket for the selected creator's Cash App details."
  },
  robux: {
    label: "◞ ° robux . .",
    short: "ROBUX",
    pickerEmoji: "<:ddnsRBX:1567792053142818846>",
    instructions: "Use `/payment set` inside the claimed ticket for the selected creator's Roblox details."
  },
  apple_pay: {
    label: "◞ ° apple pay . .",
    short: "APPLE PAY",
    pickerEmoji: "<:ddnsAP:1567792025338777730>",
    instructions: "Use `/payment set` inside the claimed ticket for the selected creator's Apple Pay details."
  },
  giftcards: {
    label: "◞ ° giftcards . .",
    short: "GIFTCARDS",
    pickerEmoji: "<:ecndiGF:1551307478170468494>",
    instructions: "Use `/payment set` inside the claimed ticket for the selected creator's giftcard instructions."
  },
  trade: {
    label: "◞ ° trade . .",
    short: "TRADE",
    pickerEmoji: "<:hmphs:1570317847765319690>",
    instructions: "Use `/payment set` inside the claimed ticket for the selected creator's trade instructions."
  }
};

const VOUCH_ADDITIONAL_REVIEW_URL =
  SERVER_CONFIG.guildId && SERVER_CONFIG.channels.additionalReview
    ? `https://discord.com/channels/${SERVER_CONFIG.guildId}/${SERVER_CONFIG.channels.additionalReview}`
    : "";

function buildPaymentReceiptText(selectedPaymentMethod, orderDetails, total) {
  return `
﹒<:dns_bnsify:1484785332355465396> ︵﹒ <:dns_bow_bnsify:1486958233209016390><:dns_bow_bnsify:1486958292063227975>
order receipt ﹒ ♡
<:dns_bnsify:1476592669697507338> order confirmation
<:clingfy_dns:1480928818041458792> agreement accepted
<:dns_bnsify:1476592669697507338> payment method: **${selectedPaymentMethod}**
<:clingfy_dns:1480928818041458792> order details: **${orderDetails}**

<:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338> <:dns_bow_bnsify:1486957880694407338><:dns_bow_bnsify:1486960407414308925>

<:clingfy_dns:1480915339570315408> total: **${total}**

<:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338> <:dns_bow_bnsify:1486957880694407338><:dns_bow_bnsify:1486960407414308925>

thank you for your purchase ♡
`.trim();
}

const PAYMENT_CONFIRM_TEXT = `
<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338>﹒<:1484785332355465396:1488563228987625572>  ︵﹒ <:1486958233209016390:1488563649919582388><:1486958292063227975:1488563662141784084>


<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338>**order __update__ ﹒** ♡

<:dns_clingfy_emoji:1476592669697507338> ♡ your order is __processing!__
-# <:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> ⁞ i’ll ping with any updates or questions!
-# <:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338>  <:1486957880694407338:1488542927998292019><:1486960407414308925:1488542914459078767><:dns_clingfy_emoji:1476592669697507338>
`.trim();

const COMMAND_META = {
  addUser: {
    name: "add-user",
    description: "Add a user to the current ticket channel.",
    options: {
      user: {
        name: "user",
        description: "User to add to the ticket"
      }
    }
  },
  removeUser: {
    name: "remove-user",
    description: "Remove a user from the current ticket channel.",
    options: {
      user: {
        name: "user",
        description: "User to remove from the ticket"
      }
    }
  },
  ban: {
    name: "ban",
    description: "Ban a user from the server.",
    options: {
      user: { name: "user", description: "User to ban" },
      deleteDays: { name: "delete_days", description: "Delete message history from the last N days (0-7)" },
      reason: { name: "reason", description: "Reason for ban" }
    }
  },
  kick: {
    name: "kick",
    description: "Kick a member from the server.",
    options: {
      user: { name: "user", description: "Member to kick" },
      reason: { name: "reason", description: "Reason for kick" }
    }
  },
  warn: {
    name: "warn",
    description: "Warn a user.",
    options: {
      user: { name: "user", description: "User to warn" },
      reason: { name: "reason", description: "Reason for warn" }
    }
  },
  timeout: {
    name: "timeout",
    description: "Timeout a member for a duration.",
    options: {
      user: { name: "user", description: "Member to timeout" },
      duration: { name: "duration", description: "Duration (e.g. 30m, 2h, 1d, or plain minutes)" },
      reason: { name: "reason", description: "Reason for timeout" }
    }
  },
  balance: {
    name: "balance",
    description: "Check your current nwerdi balance."
  },
  daily: {
    name: "daily",
    description: "Claim your daily bnsify reward."
  },
  work: {
    name: "work",
    description: "Do a lil job and earn extra balance."
  },
  give: {
    name: "give",
    description: "Give some of your balance to another user.",
    options: {
      user: { name: "user", description: "Who should receive the balance" },
      amount: { name: "amount", description: "How much to give" }
    }
  },
  adopt: {
    name: "adopt",
    description: "Adopt a random pet companion."
  },
  feed: {
    name: "feed",
    description: "Feed your adopted pet."
  },
  link: {
    name: "link",
    description: "DM a private link to a selected user.",
    options: {
      user: { name: "user", description: "User to receive the link in DMs" },
      url: { name: "url", description: "The link to DM (http/https)" }
    }
  },
  image: {
    name: "image",
    description: "Post an image in a cute embed.",
    options: {
      image: { name: "image", description: "Upload an image file" },
      url: { name: "url", description: "Image URL (http/https)" }
    }
  },
  rawText: {
    name: "rawtext",
    description: "Send raw text to a selected channel.",
    options: {
      channel: { name: "channel", description: "Channel where the message should be sent" },
      text: { name: "text", description: "Raw text to send" }
    }
  },
  imageText: {
    name: "imagetext",
    description: "Send an uploaded image as a raw message in a selected channel.",
    options: {
      channel: { name: "channel", description: "Channel where the image should be sent" },
      image: { name: "image", description: "Image to send" }
    }
  },
  payInfo: {
    name: "payinfo",
    description: "Send payment agreement embed with payment buttons.",
    options: {
      ticketChannelId: { name: "ticketchannelid", description: "Channel to send payment agreement in." }
    }
  },
  shorten: {
    name: "shorten",
    description: "Create a shortened URL.",
    options: {
      url: { name: "url", description: "Long URL to shorten" }
    }
  },
  ping: {
    name: "ping",
    description: "Check bot latency."
  },
  uptime: {
    name: "uptime",
    description: "Show how long the bot has been online."
  },
  botInfo: {
    name: "botinfo",
    description: "Show information about the bot."
  },
  serverInfo: {
    name: "serverinfo",
    description: "Show server information in a styled embed."
  },
  invites: {
    name: "invites",
    description: "Show your invite stats or another user's invite stats.",
    options: {
      user: { name: "user", description: "Optional user to check (defaults to you)" }
    }
  },
  level: {
    name: "level",
    description: "Show your level and message count.",
    options: {
      user: { name: "user", description: "Optional user to check" }
    }
  },
  leaderboard: {
    name: "leaderboard",
    description: "Show the top leveling leaderboard.",
    options: {
      limit: { name: "limit", description: "How many users to show (default 10)" }
    }
  },
  staffActivity: {
    name: "staffactivity",
    description: "Show a styled staff activity summary.",
    options: {
      user: { name: "user", description: "Optional staff member to check" }
    }
  },
  staffPoints: {
    name: "staffpoints",
    description: "Show the staff points and payout reference sheet."
  },
  staffLeaderboard: {
    name: "staffleaderboard",
    description: "Show the weekly and overall staff message rankings."
  },
  help: {
    name: "help",
    description: "Show command categories and usage."
  },
  stock: {
    name: "stock",
    description: "View the current robux stock privately or update it.",
    options: {
      edit: {
        name: "edit",
        description: "New robux stock text to save (staff only)"
      }
    }
  },
  autoresponse: {
    name: "autoresponder",
    description: "Create and manage saved automatic responses.",
    subcommands: {
      add: {
        name: "add",
        description: "Add or update an auto-response rule",
        options: {
          triggerMessage: {
            name: "trigger_message",
            description: "Exact trigger message"
          }
        }
      },
      remove: {
        name: "remove",
        description: "Remove an existing auto-response rule",
        options: {
          triggerMessage: {
            name: "trigger_message",
            description: "Exact trigger message to remove"
          }
        }
      }
    }
  },
  poll: {
    name: "poll",
    description: "Create a poll with vote buttons.",
    options: {
      question: { name: "question", description: "Poll question" },
      option1: { name: "option_1", description: "Option 1" },
      option2: { name: "option_2", description: "Option 2" },
      option3: { name: "option_3", description: "Option 3" },
      option4: { name: "option_4", description: "Option 4" },
      duration: { name: "duration", description: "Optional duration (e.g. 30m, 2h, 1d)" }
    }
  },
  reminder: {
    name: "reminder",
    description: "Set a personal reminder.",
    options: {
      in: { name: "in", description: "When to remind you (e.g. 10m, 2h, 1d)" },
      text: { name: "text", description: "Reminder text" }
    }
  },
  remind: {
    name: "remind",
    description: "Send an inactivity reminder in the current ticket."
  },
  revision: {
    name: "revision",
    description: "Send the preview-ready revision notice in the current ticket."
  },
  schedule: {
    name: "schedule",
    description: "Schedule an automatic message for later.",
    options: {
      channel: { name: "channel", description: "Channel where the message will be sent" },
      when: { name: "when", description: "When to post (e.g. 30m, 2h, 1d, or 2026-04-08 20:00)" },
      message: { name: "message", description: "Message content" }
    }
  },
  avatar: {
    name: "avatar",
    description: "Fetch Roblox avatar and account info by user ID or username",
    options: {
      userId: { name: "userid", description: "Roblox User ID (numbers only)" },
      username: { name: "username", description: "Roblox username" }
    }
  },
  translate: {
    name: "translate",
    description: "Translate text into another language.",
    options: {
      to: { name: "to", description: "Target language" },
      text: { name: "text", description: "Text to translate" },
      from: { name: "from", description: "Source language (default: auto detect)" }
    }
  },
  vouch: {
    name: "vouch",
    description: "Submit a vouch from your order ticket.",
    options: {
      rating: { name: "rating", description: "Rating out of 10." },
      review: { name: "review", description: "Your experience." },
      proof: { name: "proof", description: "Optional proof photo." }
    }
  },
  vouchCounter: {
    name: "vouchcounter",
    description: "Manage the shared vouch counter system.",
    subcommands: {
      preview: {
        name: "preview",
        description: "Preview the shared vouch channel name for a total.",
        options: {
          total: { name: "total", description: "Total vouches to preview" }
        }
      },
      add: {
        name: "add",
        description: "Add to the shared vouch total.",
        options: {
          amount: { name: "amount", description: "How many vouches to add" }
        }
      },
      set: {
        name: "set",
        description: "Set the shared vouch total exactly.",
        options: {
          total: { name: "total", description: "What the shared total should be" }
        }
      },
      setCreator: {
        name: "setcreator",
        description: "Set one creator's personal vouch total.",
        options: {
          creator: { name: "creator", description: "Which creator to update" },
          total: { name: "total", description: "What that creator's vouch total should be" }
        }
      },
      reset: {
        name: "reset",
        description: "Reset the shared vouch total to 0."
      },
      postPast: {
        name: "postpast",
        description: "Post one older vouch manually.",
        options: {
          creator: { name: "creator", description: "Who completed the order?" },
          buyer: { name: "buyer", description: "Buyer mention, ID, or name" },
          order: { name: "order", description: "What was purchased" },
          rate: { name: "rate", description: "Rating for the order" },
          feedback: { name: "feedback", description: "What they said about the order" }
        }
      },
      importFile: {
        name: "importfile",
        description: "Import older vouches from a .txt or .json file.",
        options: {
          file: { name: "file", description: "The .txt or .json file to import" },
          creator: { name: "creator", description: "Optional creator if the file does not include one" },
          countOnly: { name: "count_only", description: "Update totals without reposting every vouch" }
        }
      },
      sync: {
        name: "sync",
        description: "Import existing shared vouch messages into the database."
      },
      restore: {
        name: "restore",
        description: "Repost saved vouches from the database into the shared channel."
      }
    }
  },
  vouchEmbed: {
    name: "vouchembed",
    description: "Send the finished-order vouch reminder embed."
  },
  ugcDrop: {
    name: "ugcdrop",
    description: "Send the UGC drop embed layout with up to 7 links.",
    options: {
      link1: { name: "link1", description: "First UGC drop link (required)" },
      channel: { name: "channel", description: "Channel where the drop embed should be posted" },
      link2: { name: "link2", description: "Second UGC drop link (optional)" },
      link3: { name: "link3", description: "Third UGC drop link (optional)" },
      link4: { name: "link4", description: "Fourth UGC drop link (optional)" },
      link5: { name: "link5", description: "Fifth UGC drop link (optional)" },
      link6: { name: "link6", description: "Sixth UGC drop link (optional)" },
      link7: { name: "link7", description: "Seventh UGC drop link (optional)" },
      photo: { name: "photo", description: "Optional drop image or animated GIF uploaded from your device" }
    }
  },
  customDrop: {
    name: "customdrops",
    description: "Open an editor for a custom drop with text, embeds, links, images, and GIFs."
  },
  unentry: {
    name: "unentry",
    description: "Remove a user from an active giveaway so they can re-enter.",
    options: {
      user: { name: "user", description: "User to remove from giveaway entries" },
      giveawayId: {
        name: "giveaway_id",
        description: "Optional giveaway message ID (defaults to latest active giveaway in this channel)"
      }
    }
  },
  checkWaitlist: {
    name: "check-waitlist",
    description: "Check your current waitlist position and order status."
  },
  claimEvent: {
    name: "claimevent",
    description: "Post a first-click claim event.",
    options: {
      reward: { name: "reward", description: "What reward the winner gets" },
      details: { name: "details", description: "Optional extra text for the event" },
      image: { name: "image", description: "Optional image to include in the event embed" },
      channel: { name: "channel", description: "Where to post the claim event" }
    }
  },
  claim: {
    name: "claim",
    description: "Claim the current order ticket."
  },
  ticketClose: {
    name: "ticketclose",
    description: "Close the current ticket or another ticket channel.",
    options: {
      channel: {
        name: "channel",
        description: "Optional ticket channel to close"
      },
      reason: {
        name: "reason",
        description: "Optional reason shown before the ticket closes"
      }
    }
  },
  ticketCounter: {
    name: "ticketcounter",
    description: "Set a ticket category counter for testing.",
    options: {
      type: {
        name: "type",
        description: "Which ticket category counter to set"
      },
      number: {
        name: "number",
        description: "What number the counter should be set to"
      }
    }
  },
  ticketStatus: {
    name: "ticketstatus",
    description: "Post and manage the work status panel and ticket open state.",
    subcommands: {
      panel: {
        name: "panel",
        description: "Post or refresh the permanent work schedule and status panel.",
        options: {
          channel: {
            name: "channel",
            description: "Optional channel for the permanent status panel"
          }
        }
      },
      set: {
        name: "set",
        description: "Update a creator's visible work status.",
        options: {
          status: {
            name: "status",
            description: "The status to show on the work panel"
          },
          creator: {
            name: "creator",
            description: "Optional creator override for admins"
          }
        }
      },
      tickets: {
        name: "tickets",
        description: "Open or close all ticket types, or just one ticket category from the panel.",
        options: {
          state: {
            name: "state",
            description: "Whether new tickets should be open or closed"
          },
          type: {
            name: "type",
            description: "Optional ticket category to update instead of every ticket type"
          }
        }
      },
      refresh: {
        name: "refresh",
        description: "Refresh the saved work status panel."
      }
    }
  },
  guessNumber: {
    name: "guessnumber",
    description: "Create and manage channel guess-the-number games.",
    subcommands: {
      set: {
        name: "set",
        description: "Set the secret number for this channel game.",
        options: {
          number: { name: "number", description: "The secret number to be guessed" },
          upTo: { name: "up_to", description: "Max range shown to players (default: 100)" }
        }
      },
      end: {
        name: "end",
        description: "End the current game (host only)."
      }
    }
  },
  embedDm: {
    name: "embeddm",
    description: "DM someone your next message as an embed.",
    options: {
      user: { name: "user", description: "Who should receive the embed DM" }
    }
  },
  emoji: {
    name: "emoji",
    description: "Emoji utilities.",
    subcommands: {
      stealBulk: {
        name: "steal-bulk",
        description: "Mass clone emojis from other guilds.",
        options: {
          sourceGuild: { name: "source_guild", description: "Source guild ID (where emojis are copied from)" },
          includeAnimated: { name: "include_animated", description: "Include animated emojis too" },
          replaceExisting: { name: "replace_existing", description: "Delete same-name emoji first if it already exists" },
          maxCount: { name: "max_count", description: "Maximum emojis to attempt (default 50)" }
        }
      }
    }
  },
  // Interactive builder and workflow commands
  giveaway: {
    name: "giveaway",
    description: "Create giveaways and reroll winners.",
    subcommands: {
      start: {
        name: "start",
        description: "Start a new giveaway",
        options: {
          duration: {
            name: "duration",
            description: "How long it runs (e.g. 30m, 2h, 1d, or plain minutes)"
          },
          winners: {
            name: "winners",
            description: "How many winners"
          },
          prize: {
            name: "prize",
            description: "Prize text"
          },
          requirements: {
            name: "requirements",
            description: "Requirements shown in the giveaway embed"
          },
          host: {
            name: "host",
            description: "Host user (defaults to you)"
          },
          color: {
            name: "color",
            description: "Embed color hex like #171717"
          },
          thumbnail: {
            name: "thumbnail",
            description: "Optional thumbnail image"
          },
          image: {
            name: "image",
            description: "Optional main image"
          },
          extraRole: {
            name: "extra_role",
            description: "Bonus role #1"
          },
          extraEntries: {
            name: "extra_entries",
            description: "Entries for bonus role #1"
          },
          extraRole2: {
            name: "extra_role_2",
            description: "Bonus role #2"
          },
          extraEntries2: {
            name: "extra_entries_2",
            description: "Entries for bonus role #2"
          },
          extraRole3: {
            name: "extra_role_3",
            description: "Bonus role #3"
          },
          extraEntries3: {
            name: "extra_entries_3",
            description: "Entries for bonus role #3"
          },
          requiredRole: {
            name: "required_role",
            description: "Required role #1 to enter"
          },
          requiredRole2: {
            name: "required_role_2",
            description: "Required role #2 to enter"
          },
          requiredRole3: {
            name: "required_role_3",
            description: "Required role #3 to enter"
          }
        }
      },
      reroll: {
        name: "reroll",
        description: "Reroll the winner for an ended giveaway",
        options: {
          giveawayId: {
            name: "giveaway_id",
            description: "Original giveaway message ID (or ended message ID)"
          }
        }
      }
    }
  },
  stickyMessage: {
    name: "stickymessage",
    description: "Manage sticky messages in channels.",
    subcommands: {
      add: {
        name: "add",
        description: "Add a sticky message to the server.",
        options: {
          channel: {
            name: "channel",
            description: "Channel for this sticky message"
          },
          mode: {
            name: "mode",
            description: "How the sticky should be sent"
          }
        }
      },
      delete: {
        name: "delete",
        description: "Delete a sticky message from the server.",
        options: {
          channel: {
            name: "channel",
            description: "Channel to remove sticky from"
          }
        }
      },
      list: {
        name: "list",
        description: "List the sticky messages in the server."
      },
      button: {
        name: "button",
        description: "Add buttons to the sticky messages.",
        options: {
          channel: {
            name: "channel",
            description: "Channel that has the sticky message"
          },
          buttonId: {
            name: "button_id",
            description: "Unique ID for this button"
          },
          label: {
            name: "label",
            description: "Button label"
          },
          url: {
            name: "url",
            description: "Button link URL (https://...)"
          },
          emoji: {
            name: "emoji",
            description: "Optional emoji (unicode or custom format)"
          }
        }
      },
      removeButton: {
        name: "removebutton",
        description: "Remove buttons from the sticky messages.",
        options: {
          channel: {
            name: "channel",
            description: "Channel that has the sticky message"
          },
          buttonId: {
            name: "button_id",
            description: "ID of the button to remove"
          }
        }
      }
    }
  },
  threadTicketConfig: {
    name: "threadticketconfig",
    description: "Configure private thread-based tickets.",
    subcommands: {
      set: {
        name: "set",
        description: "Set private thread ticket configuration for this server.",
        options: {
          panelChannel: {
            name: "panel_channel",
            description: "Channel where the ticket panel should be posted"
          },
          threadParentChannel: {
            name: "thread_parent_channel",
            description: "Text channel where private ticket threads will be created"
          },
          transcriptChannel: {
            name: "transcript_channel",
            description: "Where ticket transcripts should be sent"
          },
          helperUser: {
            name: "helper_user",
            description: "Optional helper user to auto-add to new ticket threads"
          },
          supportRoleOne: {
            name: "support_role_one",
            description: "First support role to auto-add to ticket threads"
          },
          supportRoleTwo: {
            name: "support_role_two",
            description: "Second support role to auto-add to ticket threads"
          },
          complianceRole: {
            name: "compliance_role",
            description: "Role pinged after customer submits ticket form"
          }
        }
      },
      show: {
        name: "show",
        description: "Show current private thread ticket configuration."
      },
      panel: {
        name: "panel",
        description: "Send the private thread ticket panel.",
        options: {
          channel: {
            name: "channel",
            description: "Optional channel override for this panel post"
          }
        }
      }
    }
  },
  roleAll: {
    name: "roleall",
    description: "Give selected roles to every member in this server (mass autorole)."
  },
  embed: {
    name: "embed",
    description: "Paste text, preview, then save embed.",
    options: {
      channel: {
        name: "channel",
        description: "Channel where the embed should be posted"
      },
      image: {
        name: "image",
        description: "Optional image or animated GIF uploaded from your device"
      }
    }
  },
  order: {
    name: "order",
    description: "Post and pin a new order card with queue updates.",
    options: {
      customer: {
        name: "customer",
        description: "Customer for this order"
      },
      items: {
        name: "items",
        description: "Items in this order"
      },
      fastpass: {
        name: "fastpass",
        description: "Whether this order has Fastpass"
      },
      payment: {
        name: "payment",
        description: "Payment details for this order"
      },
      total: {
        name: "total",
        description: "Order total for finished receipt update"
      },
      ticketChannel: {
        name: "ticket_channel",
        description: "Ticket channel where update embeds should be sent"
      }
    }
  },
  ticketTos: {
    name: "tickettos",
    description: "Resend the ticket TOS prompt and require acceptance again.",
    options: {
      channel: {
        name: "channel",
        description: "Optional ticket channel to resend the TOS prompt in"
      }
    }
  },
  ugc: {
    name: "ugc",
    description: "Send the UGC order form layout."
  }
};

const FOOTER_COPY = {
  default: "creds /wishie",
  paymentMini: "-# wishie",
  avatarInfo: "Roblox User Info",
  roleAll: {
    progress: "creds /wishie · mass autorole",
    intro: "creds /wishie · select roles, then confirm",
    preview: "creds /wishie · confirm to start",
    cancel: "creds /wishie"
  }
};

// Embed builder content
const EMBED_BUILDER = {
  shared: {
    footers: FOOTER_COPY
  },
  core: {
    levelUp: ({ user, safeLevel, xpIntoLevel, xpForNextLevel }) =>
      `꒰<:hmphs:1570317847765319690>꒱ **level up!**
<:__:1567791778185347162> ♡⌢﹒__user__: ${user}
<:__:1567791778185347162> ♡⌢﹒__level__: ${safeLevel}
<:__:1567791778185347162> ♡⌢﹒__xp__: ${xpIntoLevel.toLocaleString()} / ${xpForNextLevel.toLocaleString()}

 <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>`,
    streakOngoing: ({ user, safeStreak }) =>
      `## ꒰ streak still going! ꒱ <:hmphs:1569831444669403187>

-# ―﹒<:aa:1567983559828967535> user : **${user}**
-# ―﹒<:aa:1567983559828967535> current streak : **${safeStreak.toLocaleString()} day${safeStreak === 1 ? "" : "s"}**

<:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>`,
    automodWarningDm: ({ user, violationLabel }) =>
      `## ꒰<:hmphs:1570317847765319690>꒱ warning issued!

-# <:aa:1567983559828967535> member : **${user}**
-# <:aa:1567983559828967535> requirement : **server tag or server boost**
-# <:aa:1567983559828967535> violation : **${violationLabel}**

-# <:aa:1567983559828967535> **please read carefully!**
-# <:aa:1567983559828967535> sending GIFs, images, and other media is restricted until you apply our server tag or boost the server. please complete one of these requirements to unlock media permissions, as repeated attempts to bypass this restriction may result in further moderation action. thank you for understanding! 

<:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>`,
    ugcTicketOrderSummary: ({
      textName,
      scale,
      styleTheme,
      references,
      colorsAndCharms,
      paymentMethod,
      fastpassOrUpload
    }) =>
      `<:dnsnwerdi:1505365005904904303>  ﹒﹒ ୨♡୧ 𝑜𝑟𝑑𝑒𝑟 𝑠𝑢𝑚𝑚𝑎𝑟𝑦 ୨♡୧

<:dns_nwerdi:1480928818041458792> ︴**text / name:** ${textName}

<:dns_nwerdi:1480928818041458792> ︴**scale:** ${scale}

<:dns_nwerdi:1480928818041458792> ︴**style / theme** ${styleTheme}

<:dns_nwerdi:1480928818041458792> ︴**references:** ${references}

<:dns_nwerdi:1480928818041458792> ︴**colors + charms:** ${colorsAndCharms}

<:dns_nwerdi:1480928818041458792> ︴**payment method:** ${paymentMethod}

<:dns_nwerdi:1480928818041458792> ︴**fastpass / upload:** ${fastpassOrUpload}

<:nwerdi_dns:1476592669697507338> ୨♡୧ ─────────── ୨♡୧
╰﹒♡﹒thank you for ordering!`,
    itemTicketOrderSummary: ({
      itemType,
      itemDetails,
      duration,
      quantity,
      paymentMethod
    }) =>
      `<:dnsnwerdi:1505365005904904303>  ﹒﹒ ୨♡୧ 𝑜𝑟𝑑𝑒𝑟 𝑠𝑢𝑚𝑚𝑎𝑟𝑦 ୨♡୧

<:dns_nwerdi:1480928818041458792> ︴**item type:** ${itemType}

<:dns_nwerdi:1480928818041458792> ︴**item name/details:** ${itemDetails}

<:dns_nwerdi:1480928818041458792> ︴**duration:** ${duration}

<:dns_nwerdi:1480928818041458792> ︴**quantity:** ${quantity}

<:dns_nwerdi:1480928818041458792> ︴**payment method:** ${paymentMethod}

<:nwerdi_dns:1476592669697507338> ୨♡୧ ─────────── ୨♡୧
╰﹒♡﹒thank you for ordering!`,
    supportTicketOrderSummary: ({
      discordUsername,
      supportNeed,
      supportCategory,
      supportDescription,
      supportWhen,
      supportProof
    }) =>
      `<:dnsnwerdi:1505365005904904303>  ﹒﹒ ୨♡୧ 𝑠𝑢𝑝𝑝𝑜𝑟𝑡 𝑠𝑢𝑚𝑚𝑎𝑟𝑦 ୨♡୧

<:dns_nwerdi:1480928818041458792> ︴**discord username:** ${discordUsername}

<:dns_nwerdi:1480928818041458792> ︴**what do you need help with?:** ${supportNeed}

<:dns_nwerdi:1480928818041458792> ︴**category:** ${supportCategory}

<:dns_nwerdi:1480928818041458792> ︴**describe your issue:** ${supportDescription}

<:dns_nwerdi:1480928818041458792> ︴**when did it happen?:** ${supportWhen}

<:dns_nwerdi:1480928818041458792> ︴**any proof or screenshots?:** ${supportProof}

<:nwerdi_dns:1476592669697507338> ୨♡୧ ─────────── ୨♡୧
╰﹒♡﹒thank you for reaching out!`,

    embedDmCheckDm: `
<:dnsapnwerdi:1508315920819552348>  ♡ **this bot just messaged you!**

**please check your DMs and read everything carefully before continuing.**
**missing the instructions may prevent you from completing the process. **
`.trim()
  },

  commands: {
    addUser: {
      result: ({ targetUser, channel }) =>
        `_ _
## 𓂋   ticket update  <:BDNS:1557089107664969760>   𓈒◟ ͜◞
_ _
<:BDNS:1546378071001669633>．**user added** -﹒
<:BDNS:1546378071001669633>．user: ${targetUser} (\`${targetUser.id}\`)
<:BDNS:1546378071001669633>．channel: ${channel}`,
      error: (message) => `### <:poutsy:1476477591782428753> failed
-# ${message}`
    },
    removeUser: {
      result: ({ targetUser, channel }) =>
        `_ _
## 𓂋   ticket update  <:BDNS:1557089107664969760>   𓈒◟ ͜◞
_ _
<:BDNS:1546378071001669633>．**removed user** -﹒
<:BDNS:1546378071001669633>．user: ${targetUser} (\`${targetUser.id}\`)
<:BDNS:1546378071001669633>．channel: ${channel}`,
      error: (message) => `### failed
-# ${message}`
    },
    moderationError: (message) => `### moderation failed
-# ${message}`,
    ban: ({ targetUser, moderatorUser, reason, deleteDays }) =>
      `##  ꒰ <:BDNS:1557089107664969760> ꒱ moderation update!

-# <:ADNS:1476592669697507338> ♡⌢﹒action: **ban**
-# <:ADNS:1476592669697507338> ♡⌢﹒target: ${targetUser} (\`${targetUser.id}\`)
-# <:ADNS:1476592669697507338> ♡⌢﹒moderator: ${moderatorUser}
-# <:ADNS:1476592669697507338> ♡⌢﹒reason: ${reason}
-# <:ADNS:1476592669697507338> ♡⌢﹒deleted messages: **${deleteDays} day${deleteDays === 1 ? "" : "s"}**

<:ADNS:1476592669697507338> <:CDNS:1551307302731251722><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307302731251722>`,
    kick: ({ action, targetUser, moderatorUser, reason, extraLine }) =>
      `##  ꒰ <:BDNS:1557089107664969760> ꒱ moderation update! 

-# <:ADNS:1476592669697507338> ♡⌢﹒action: **${action}**
-# <:ADNS:1476592669697507338> ♡⌢﹒target: ${targetUser}
-# <:ADNS:1476592669697507338> ♡⌢﹒moderator: ${moderatorUser}
-# <:ADNS:1476592669697507338> ♡⌢﹒reason: ${reason}
-# ${extraLine ? `${extraLine}` : ""}
<:ADNS:1476592669697507338> <:CDNS:1551307302731251722><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307302731251722>`,
    warn: ({ targetUser, moderatorUser, reason }) =>
      `##  ꒰ <:BDNS:1557089107664969760> ꒱ moderation update!

-# <:ADNS:1476592669697507338> ♡⌢﹒action: **warn**
-# <:ADNS:1476592669697507338> ♡⌢﹒target: ${targetUser} (\`${targetUser.id}\`)
-# <:ADNS:1476592669697507338> ♡⌢﹒moderator: ${moderatorUser}
-# <:ADNS:1476592669697507338> ♡⌢﹒reason: ${reason}

<:ADNS:1476592669697507338> <:CDNS:1551307302731251722><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307302731251722>`,
    timeout: ({ targetUser, moderatorUser, reason, durationText, untilUnix }) =>
      `## ꒰ <:BDNS:1557089107664969760> ꒱ moderation update! 

-# <:ADNS:1476592669697507338> ♡⌢﹒action: **timeout**
-# <:ADNS:1476592669697507338> ♡⌢﹒target: ${targetUser}
-# <:ADNS:1476592669697507338> ♡⌢﹒moderator: ${moderatorUser}
-# <:ADNS:1476592669697507338> ♡⌢﹒duration: **${durationText}**
-# <:ADNS:1476592669697507338> ♡⌢﹒ends: <t:${untilUnix}:R>
-# <:ADNS:1476592669697507338> ♡⌢﹒reason: ${reason}

<:ADNS:1476592669697507338> <:CDNS:1551307302731251722><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307302731251722>`,
    balanceError: (message) => `### <:poutsy:1476477591782428753> balance unavailable
-# ${message}`,
    balance: (amountText) =>
      `<:clingfy_dns:1480928818041458792>  | your balance is **${amountText}** <:dns_bnsify:1488604005390356641>
you’re literally LOADED in cuteness like… billionaire status fr`,
    dailyError: (message) => `### <:poutsy:1476477591782428753> daily unavailable
-# ${message}`,
    dailyCooldown: (retryUnix) =>
      `<:clingfy_dns:1480928818041458792>  | you already claimed your goodies today
come back <t:${retryUnix}:R> for more goodies <:dns_bnsify:1476592669697507338>`,
    dailySuccess: (amountText) =>
      `<:clingfy_dns:1480928818041458792>  | you got **${amountText}** of <:dns_bnsify:1476592669697507338>
come back tomorrow for more goodies <:dns_bnsify:1476592669697507338>`,
    workError: (message) => `### <:poutsy:1476477591782428753> work unavailable
-# ${message}`,
    workCooldown: (retryUnix) =>
      `<:clingfy_dns:1480928818041458792>  | you’re still tired from your last shift
clock back in <t:${retryUnix}:R> <:dns_bnsify:1488604005390356641>`,
    workSuccess: (amountText) =>
      `<:clingfy_dns:1480928818041458792>  | you worked hard and earned **${amountText}** <:dns_bnsify:1488604005390356641>
cute hustle, huge gains`,
    giveError: (message) => `### <:poutsy:1476477591782428753> give unavailable
-# ${message}`,
    giveSuccess: ({ fromUser, targetUser, amountText }) =>
      `<:clingfy_dns:1480928818041458792>  | ${fromUser} gave ${targetUser} **${amountText}** <:dns_bnsify:1476592669697507338>
sharing is caring… kinda adorable`,
    adoptError: (message) => `### <:poutsy:1476477591782428753> adopt unavailable
-# ${message}`,
    adoptSuccess: (pet) =>
      `<:clingfy_dns:1480928818041458792>  | you adopted a **${pet}**!!
take good care of them… they already love you <:dns_bnsify:1476592669697507338>`,
    feedError: (message) => `### <:poutsy:1476477591782428753> feed unavailable
-# ${message}`,
    feedSuccess: () =>
      `<:poutsy:1476477591782428753>  | you fed your pet <:dns_bnsify:1476588444506390660>
they look so happy omg <:dns_bnsify:1476592669697507338>`,
    linkError: (message) => `### <:poutsy:1476477591782428753> link failed
-# ${message}`,
    linkDm: ({ fromUser, url }) =>
      `﹒⁘‿♡‿⁘﹒  **private link**﹒⁘‿♡‿⁘﹒ 
<:__:1567791778185347162> 
> ♡﹕꒰ **you’ve received a private dm link!** 
> ╰ <:hmphs:1570317908138135603> ﹒a special link sent just for you ♡
> 
> ♡﹕꒰ **your private link** 
> ╰ <:hmphs:1570317908138135603> ﹒${url}
> 
> <a:aa:1572873826553823353>﹕꒰ thank you for buying !`,
    imageError: (message) => `### <:poutsy:1476477591782428753> image failed
-# ${message}`,
    shortenError: (message) => `### <:poutsy:1476477591782428753> shorten failed
-# ${message}`,
    shortenSuccess: ({ normalizedUrl, shortUrl }) =>
      `### <:ADNS:1476592669697507338> __short link__ ♡

<:ADNS:1476592669697507338> original: ${normalizedUrl.slice(0, 900)}
<:ADNS:1476592669697507338> short: ${shortUrl}

<:ADNS:1476592669697507338> <:CDNS:1551307302731251722><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307302731251722>`,
    pingError: (message) => `### <:poutsy:1476477591782428753> ping failed
-# ${message}`,
    ping: ({ gatewayMs, apiMs }) =>
      `### <:ADNS:1476592669697507338> __ping__ ♡

<:ADNS:1476592669697507338> gateway: **${gatewayMs}ms**
<:ADNS:1476592669697507338> api: **${apiMs}ms**

<:ADNS:1476592669697507338> <:CDNS:1551307302731251722><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307302731251722>`,
    uptimeError: (message) => `### <:poutsy:1476477591782428753> uptime failed
-# ${message}`,
    uptime: ({ formattedUptime, startedAtUnix }) =>
      `### <:ADNS:1476592669697507338> __uptime__ ♡

<:ADNS:1476592669697507338> online for: **${formattedUptime}**
<:ADNS:1476592669697507338> started: <t:${startedAtUnix}:F>

<:ADNS:1476592669697507338> <:CDNS:1551307302731251722><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307302731251722>`,
    botInfoError: (message) => `### <:poutsy:1476477591782428753> botinfo unavailable
-# ${message}`,
    botInfo: ({ botUser, guildCount, commandCount, pingMs, uptimeText, startedAtUnix, memoryMb }) =>
      `## <:ADNS:1476592669697507338> __bot info__ ♡

<:ADNS:1476592669697507338> name: **${botUser.username}**
<:ADNS:1476592669697507338> id: \`${botUser.id}\`
<:ADNS:1476592669697507338> servers: **${guildCount.toLocaleString()}**
<:ADNS:1476592669697507338> loaded commands: **${commandCount.toLocaleString()}**
<:ADNS:1476592669697507338> gateway ping: **${pingMs}ms**
<:ADNS:1476592669697507338> uptime: **${uptimeText}**
<:ADNS:1476592669697507338> started: <t:${startedAtUnix}:R>
<:ADNS:1476592669697507338> memory: **${memoryMb} MB**

<:ADNS:1476592669697507338> <:CDNS:1551307302731251722><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307282699124806><:CDNS:1551307302731251722>`,
    serverInfoError: (message) => `### serverinfo unavailable
-# ${message}`,
    serverInfo: ({
      guildName,
      guildId,
      ownerMention,
      createdUnix,
      memberCount,
      humans,
      bots,
      channelCount,
      textChannels,
      voiceChannels,
      forumChannels,
      stageChannels,
      categoryChannels,
      threadChannels,
      roleCount,
      boostCount,
      boostTier,
      verificationLevel,
      vanityCode
    }) =>
      `### <:dns_clingfy_emoji:1476592669697507338> __server info__ ♡

<:dns_clingfy_emoji:1476592669697507338> name: **${guildName}**
<:dns_clingfy_emoji:1476592669697507338> id: \`${guildId}\`
<:dns_clingfy_emoji:1476592669697507338> owner: ${ownerMention}
<:dns_clingfy_emoji:1476592669697507338> created: <t:${createdUnix}:F>

<:dns_clingfy_emoji:1476592669697507338> members: **${memberCount.toLocaleString()}**
-# <:dns_clingfy_emoji:1476592669697507338> humans: ${humans.toLocaleString()} • bots: ${bots.toLocaleString()}

<:dns_clingfy_emoji:1476592669697507338> channels: **${channelCount.toLocaleString()}**
-# <:dns_clingfy_emoji:1476592669697507338> text: ${textChannels} • voice: ${voiceChannels} • forum: ${forumChannels}
-# <:dns_clingfy_emoji:1476592669697507338> stage: ${stageChannels} • categories: ${categoryChannels} • threads: ${threadChannels}

<:dns_clingfy_emoji:1476592669697507338> roles: **${roleCount.toLocaleString()}**
<:dns_clingfy_emoji:1476592669697507338> boosts: **${boostCount.toLocaleString()}** (tier ${boostTier})
<:dns_clingfy_emoji:1476592669697507338> verification: **${verificationLevel}**
<:dns_clingfy_emoji:1476592669697507338> vanity: **${vanityCode}**

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
    invitesError: (message) => `### <:poutsy:1476477591782428753> invite stats unavailable
-# ${message}`,
    invites: ({ targetUser, stats }) =>
      `### <:dns_clingfy_emoji:1476592669697507338> __invite stats__ ♡

<:dns_clingfy_emoji:1476592669697507338> user: ${targetUser}
<:dns_clingfy_emoji:1476592669697507338> total invites: **${stats.totalInvites.toLocaleString()}**
<:dns_clingfy_emoji:1476592669697507338> real: **${stats.realInvites.toLocaleString()}**
<:dns_clingfy_emoji:1476592669697507338> fake: **${stats.fakeInvites.toLocaleString()}**
<:dns_clingfy_emoji:1476592669697507338> left: **${stats.leftInvites.toLocaleString()}**

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
    levelError: (message) => `### <:poutsy:1476477591782428753> stats unavailable
-# ${message}`,
    level: ({ targetUser, stats }) =>
      `### <:dns_clingfy_emoji:1476592669697507338> __level__ ♡

<:dns_clingfy_emoji:1476592669697507338> user: ${targetUser}
<:dns_clingfy_emoji:1476592669697507338> level: **${stats.level.toLocaleString()}**
<:dns_clingfy_emoji:1476592669697507338> messages: **${stats.messageCount.toLocaleString()}**

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
    staffActivityError: (message) => `### <:poutsy:1476477591782428753> staff activity unavailable
-# ${message}`,
    leaderboardError: (message) => `### <:poutsy:1476477591782428753> leaderboard unavailable
-# ${message}`,
    leaderboardEmpty: () =>
      `### <:dns_clingfy_emoji:1476592669697507338> __leaderboard__ ♡

<:dns_clingfy_emoji:1476592669697507338> no message stats yet.

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
    leaderboard: (lines) =>
      `### <:dns_clingfy_emoji:1476592669697507338> __level leaderboard__ ♡

${lines.join("\n\n")}

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
    staffActivity: ({
      targetUser,
      messageCount,
      activityLevel,
      pointsEarned,
      messagesToday,
      messagesThisWeek,
      totalServerMessages,
      currentPlace,
      nextRankGoal
    }) =>
      `<:__:1567791778185347162> <a:ccc:1567806881785839746>  <:hmphs:1569831472909525162><:bb:1569218056373272709><:hmphs:1569831509731442720> <a:ccc:1567806881785839746>
## ．꒰<:aa:1567791793758535731> __staff activity report__
<:__:1567791778185347162>

<:hmphs:1569830598376169473> _ _ **staff information.**
<:aa:1574316067709517966> staff member: **${targetUser}** <:hmphs:1569830553492914286>
<:aa:1574316067709517966> activity level: **${activityLevel}**
<:aa:1574316067709517966> messages sent: **${messageCount.toLocaleString()}**
<:aa:1574316067709517966> points earned: **${pointsEarned.toLocaleString()} pts**

<:hmphs:1569830598376169473> _ _ **activity summary.**
<:aa:1574316067709517966> messages today: **${messagesToday.toLocaleString()}** <:hmphs:1569830553492914286>
<:aa:1574316067709517966> messages this week: **${messagesThisWeek.toLocaleString()}**
<:aa:1574316067709517966> total server messages: **${totalServerMessages.toLocaleString()}**

<:hmphs:1569830598376169473> _ _ **staff ranking.**
<:aa:1574316067709517966> current placement: **${currentPlace}** <:hmphs:1569830553492914286>
<:aa:1574316067709517966> next rank goal: **${nextRankGoal}**`,
    staffPoints: () =>
      `<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰<:hmphs:1570317847765319690> __staff points & rewards__
<:__:1567791778185347162>

<:hmphs:1569830598376169473> _ _ **points to robux conversion.** <:hmphs:1569830553492914286>
<:hmphs:1570317847765319690> 1,000 points = 100 robux 
<:hmphs:1570317847765319690> 2,500 points = 250 robux
<:hmphs:1570317847765319690> 5,000 points = 500 robux
<:hmphs:1570317847765319690> 7,500 points = 750 robux
<:hmphs:1570317847765319690> 10,000 points = 1,000 robux

<:hmphs:1569830598376169473> _ _ **bonus rewards.** <:hmphs:1569830553492914286>
<:hmphs:1570317847765319690> #1 staff member = extra 500 robux
<:hmphs:1570317847765319690> #2 staff member = extra 250 robux
<:hmphs:1570317847765319690> #3 staff member = extra 100 robux

<a:ccc:1567806881785839746>  <:hmphs:1569831472909525162><:bb:1569218056373272709><:hmphs:1569831509731442720> <a:ccc:1567806881785839746>

<:hmphs:1569830598376169473> _ _ **message point system.** <:hmphs:1569830553492914286>
<:hmphs:1570317847765319690> 1 message = 5 points
<:hmphs:1570317847765319690> 5 messages = 25 points
<:hmphs:1570317847765319690> 10 messages = 50 points
<:hmphs:1570317847765319690> 25 messages = 125 points
<:hmphs:1570317847765319690> 50 messages = 250 points`,
    staffLeaderboard: ({ weeklyLines, overallLines }) =>
      `<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰ <:hawh:1570632825378443335> __staff leaderboard__
<:__:1567791778185347162>
<:hmphs:1569830598376169473> _ _ **weekly rankings.**
<:aa:1573008293381546115> ${weeklyLines.join("\n")}

<a:ccc:1567806881785839746> <:hmphs:1569831472909525162><:bb:1569218056373272709><:hmphs:1569831509731442720> <a:ccc:1567806881785839746>

<:hmphs:1569830598376169473> _ _ **overall rankings.**
<:aa:1573008293381546115> ${overallLines.join("\n")}

<:hmphs:1569830598376169473> _ _ **ranking details.**
<:aa:1573008293381546115> weekly — last 7 days
<:aa:1573008293381546115> overall — lifetime tracked messages

-# <:bb:1569218056373272709> a little appreciation`,
    help: {
      pages: {
        general: {
          title: "general commands",
          commands: [
            "`/help` — open this help menu",
            "`/stock` — view current robux stock privately",
            "`/ping` — check bot latency",
            "`/uptime` — show bot uptime",
            "`/botinfo` — show bot stats",
            "`/serverinfo` — server details",
            "`/image` — post an image embed",
            "`/avatar` — Roblox avatar lookup",
            "`/leaderboard` — message xp leaderboard",
            "`/msgs` — user message stats",
            "`/balance` — check your currency",
            "`/daily` — claim daily reward",
            "`/work` — earn random payout"
          ]
        },
        utility: {
          title: "utility commands",
          commands: [
            "`/embed` — custom embed builder",
            "`/poll` — create button polls",
            "`/reminder` — personal reminder",
            "`/schedule` — auto message at time",
            "`/translate` — translate text",
            "`/shorten` — shorten URL",
            "`/give` — send balance to user",
            "`/adopt` — adopt random pet",
            "`/feed` — feed your pet",
            "`/autoresponder` — build and manage automatic replies",
            "`/sticky` — persistent sticky-note builder"
          ]
        },
        admin: {
          title: "admin / staff commands",
          commands: [
            "`/kick`, `/timeout`, `/ban` — moderation",
            "`/staffactivity` — styled staff activity card",
            "`/staffleaderboard` — weekly + overall staff ranks",
            "`/staffpoints` — staff points payout reference",
            "`/roleall` — mass role assign",
            "`/emoji steal-bulk` — clone emojis",
            "`/giveaway` — start/reroll giveaways",
            "`/guessnumber` — channel number game",
            "`/link` — DM a selected user a link",
            "`/payinfo`, `/payreciept`, `/confirmorder`, `/completeorder`",
            "`/item`, `/ugc`, `/ugcdrop`"
          ]
        }
      },
      error: (message) => `### <:poutsy:1476477591782428753> help unavailable
-# ${message}`,
      page: (page) =>
        `### <:dns_clingfy_emoji:1476592669697507338> __help__ ♡

<:dns_clingfy_emoji:1476592669697507338> category: **${page.title}**

${page.commands.map((line) => `<:dns_clingfy_emoji:1476592669697507338> ${line}`).join("\n")}

<:dns_clingfy_emoji:1476592669697507338> use the buttons below to switch category

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    },
    stock: {
      error: (message) => `### <:poutsy:1476477591782428753> stock unavailable
-# ${message}`,
      view: ({ robuxText, updatedLine }) =>
        `## <:nwerdi_dns:1476592669697507338> **stock**

︶︶︶୨୧︶︶︶

<:dns_nwerdi:1480928818041458792>**robux**
${robuxText}

${updatedLine}
-# open an **item** ticket if you want to buy
<a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798><a:dns_nwerdi:1476743418465222798>`,
      updated: (robuxText) =>
        `### <:nwerdi_dns:1476592669697507338> stock __updated__ ♡

<:nwerdi_dns:1476592669697507338> robux stock saved as: ${robuxText}

<:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338> <:dns_nwerdi:1486957880694407338><:nwerdidns:1486960407414308925>`
    },
    autoresponse: {
      error: (text) => `### <:poutsy:1476477591782428753> autoresponse failed
-# ${text}`,
      prompt: (trigger) =>
        `### <:dns_clingfy_emoji:1476592669697507338> autoresponse builder
-# trigger: **${trigger}**
-# paste the bot response as your next message
-# spacing/new lines are kept exactly
-# type \`cancel\` to abort`,
      success: (text) =>
        `### <:dns_clingfy_emoji:1476592669697507338> autoresponse __updated__ ♡

${text}

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    },
    poll: {
      error: (message) => `### <:poutsy:1476477591782428753> poll failed
-# ${message}`,
      statusLine: ({ ended, endAtMs }) =>
        ended
          ? `<:dns_clingfy_emoji:1476592669697507338> status: **ended**`
          : endAtMs
            ? `<:dns_clingfy_emoji:1476592669697507338> ends: <t:${Math.floor(endAtMs / 1000)}:R>`
            : `<:dns_clingfy_emoji:1476592669697507338> ends: **manual (no timer)**`,
      voteLine: ({ option, count, percent }) =>
        `<:dns_clingfy_emoji:1476592669697507338> **${option}** — **${count}** vote${count === 1 ? "" : "s"} (${percent}%)`,
      body: ({ question, hostId, statusLine, lines, totalVotes }) =>
        `### <:dns_clingfy_emoji:1476592669697507338> __poll__ ♡

<:dns_clingfy_emoji:1476592669697507338> question: **${question}**
<:dns_clingfy_emoji:1476592669697507338> created by: <@${hostId}>
${statusLine}

${lines.join("\n")}

<:dns_clingfy_emoji:1476592669697507338> total votes: **${totalVotes}**

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
      posted: (jumpUrl) =>
        `### <:dns_clingfy_emoji:1476592669697507338> poll posted ♡

<:dns_clingfy_emoji:1476592669697507338> message: [jump to poll](${jumpUrl})

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    },
    reminder: {
      error: (message) => `### <:poutsy:1476477591782428753> reminder failed
-# ${message}`,
      set: ({ text, dueAtMs }) => {
        const dueUnix = Math.floor(dueAtMs / 1000);
        return (
          `### <:dns_clingfy_emoji:1476592669697507338> reminder set ♡

<:dns_clingfy_emoji:1476592669697507338> text: ${text}
<:dns_clingfy_emoji:1476592669697507338> due: <t:${dueUnix}:F> (<t:${dueUnix}:R>)

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
        );
      },
      due: (text) =>
        `### <:dns_clingfy_emoji:1476592669697507338> reminder ♡

<:dns_clingfy_emoji:1476592669697507338> ${text}

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    },
    remind: {
      inactivityNotice: ({ hoursText, hourLabel }) =>
        `ㅤ
## ꒰<:hmphs:1570317847765319690>꒱ inactivity notice!
-# <:__:1567791778185347162><:__:1567791778185347162><:__:1567791778185347162>  ꒰ hii hii lovely ꒱

-# <:acndi:1476592669697507338> ♡⌢﹒this ticket has been inactive for **${hoursText} ${hourLabel}**
-# <:acndi:1476592669697507338> ♡⌢﹒please send a reply soon to keep your ticket open
-# <:acndi:1476592669697507338> ♡⌢﹒any message will reset the inactivity timer

-# ♡⌢﹒thank you for understanding! we hope to hear from you soon ♡

<:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>`
    },
    schedule: {
      error: (message) => `### <:poutsy:1476477591782428753> schedule failed
-# ${message}`,
      success: ({ targetChannel, messageContent, postAtMs }) => {
        const postUnix = Math.floor(postAtMs / 1000);
        return (
          `### <:dns_clingfy_emoji:1476592669697507338> auto message scheduled ♡

<:dns_clingfy_emoji:1476592669697507338> channel: ${targetChannel}
<:dns_clingfy_emoji:1476592669697507338> time: <t:${postUnix}:F> (<t:${postUnix}:R>)
<:dns_clingfy_emoji:1476592669697507338> message: ${messageContent.slice(0, 400)}

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
        );
      }
    },
    ticketStatus: {
      error: (message) => `### <:poutsy:1476477591782428753> ticket status failed
-# ${message}`,
      panelPosted: (targetChannel) => `### <:dns_clingfy_emoji:1476592669697507338> ticket status panel ready
-# posted or refreshed in ${targetChannel}`,
      statusSaved: (creatorLabel, status) => `### <:dns_clingfy_emoji:1476592669697507338> status updated
-# ${creatorLabel} is now set to **${status}**`,
      ticketsStateSaved: (stateLabel) => `### <:dns_clingfy_emoji:1476592669697507338> ticket panel updated
-# new ticket creation is now **${stateLabel}**`,
      ticketTypeStateSaved: (ticketTypeLabel, stateLabel) => `### <:dns_clingfy_emoji:1476592669697507338> ticket panel updated
-# **${ticketTypeLabel}** ticket creation is now **${stateLabel}**`,
      refreshed: (targetChannel) => `### <:dns_clingfy_emoji:1476592669697507338> ticket status refreshed
-# panel updated in ${targetChannel}`
    },
    avatar: {
      error: (message) => ({
        title: "Unable to fetch Roblox user",
        description: message,
        footer: FOOTER_COPY.avatarInfo
      }),
      title: ({ username, displayName }) => `${username} (@${displayName})`,
      fields: {
        userId: "<:dns_clingfy_emoji:1486958411034656919> User ID",
        created: "<:clingfy_dns:1482537817035768043> Account Created"
      },
      footer: FOOTER_COPY.avatarInfo
    },
    translate: {
      error: (message) => `### <:poutsy:1476477591782428753> translate failed
-# ${message}`,
      success: ({ detectedSource, targetLanguage, originalText, translatedText }) =>
        `### <:dns_clingfy_emoji:1476592669697507338> __translate__ ♡

<:dns_clingfy_emoji:1476592669697507338> from: **${detectedSource}**
<:dns_clingfy_emoji:1476592669697507338> to: **${targetLanguage}**

**original**
${originalText.slice(0, 1000)}

**translated**
${translatedText.slice(0, 1000)}

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    },
    vouch: {
      message: ({
        creatorMention,
        creator,
        buyer,
        orderType,
        rating,
        feedback
      }) =>
        `## ꒰vouch꒱ <:hmphs:1569831472909525162><:hmphs:1569831509731442720> 

<a:ccc:1567806881785839746> ︵﹒꒱ <:bb:1567791873139937322> **creator**: ${creatorMention || creator} 
꒰ ﹒﹒ ۫ ׅ <:aa:1567983559828967535>**buyer**: ${buyer}

<a:ccc:1567806881785839746> ︵﹒꒱ <:bb:1567791873139937322> **order**: ${orderType}
꒰ ﹒﹒ ۫ ׅ <:aa:1567983559828967535>**rating**: ${rating}

<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>

<:__:1567791778185347162> ꒰ <:ii:1567806899422892092> ꒱ **feedback** ⏤
꒰${feedback}`
    },
    vouchEmbed: {
      reminder: () =>
        `# ﹒order complete!  <a:dns_bnsify:1490186330150277160>

__your order has been finished__ ♡
please don’t forget to leave a vouch!

➜ use /vouch in this ticket
➜ say what you received + your thoughts
➜ add proof if you want to

<:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338> buy again soon!  <a:dns_bnsify:1476620441908154429>
<a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798>`
    },
    ugcDrop: {
      body: ({ dropsList, groupLink }) =>
        `<:zzcndi:1476589460425539626> ‿︵‿₊୨ <:heartCNDIdns:1505588445249011935> ୧₊‿︵‿ <:zzcndi:1476589491161665729>

╭﹒ <a:heartCNDIdns:1476620441908154429> **ᥒᥱᥕ ძrop . . .** <a:cndibby:1543713487715442893>
┊ ┊ **${dropsList}** — don't miss out ♡﹒ 
┊ ┊ **shop the new drop** before it’s gone
╰﹒ **[join the group to buy & support](<${groupLink}>!)**`
    },
    customDrop: {
      // Edit this wrapper if you want every /customdrops post to share extra decoration.
      body: ({ message, linksText }) =>
        `${message}${linksText ? `\n\n${linksText}` : ""}`,
      editorPanel: ({ targetChannel, pingEnabled, plainMessageSet, linkCount, imageSet, aboveCount, belowCount, maximumExtras }) =>
        `### <:dns_clingfy_emoji:1476592669697507338> custom drop editor
-# target: ${targetChannel}
-# plain message above embeds: **${plainMessageSet ? "set" : "none"}**
-# links: **${linkCount}** · image/GIF: **${imageSet ? "set" : "none"}**
-# role + user pings: **${pingEnabled ? "on" : "off"}** (ping line always appears first)
-# extra embeds: **${aboveCount} above** · **${belowCount} below** (${maximumExtras} max)
-# use the dropdown to reopen, edit, or delete any added embed`
    },
    checkWaitlist: {
      error: (message) => `### <:poutsy:1476477591782428753> waitlist unavailable
-# ${message}`,
      status: ({ userMention, positionText, serviceText, statusText }) =>
        `<a:dns_nwerdi:1477541213384081490>  **Waitlist Status**

<:dns_clingfy_emoji:1484785493307687005><:dns_nwerdi:1480928820637859970> __User__: ${userMention}
<:dns_nwerdi:1486958411034656919><:dns_nwerdi:1480928820637859970> __Position__: ${positionText}
<a:nwerdi_dns:1480915574975369226><:dns_nwerdi:1480928820637859970>  __Service__: ${serviceText}
<:dns_nwerdi:1482537817035768043><:dns_nwerdi:1480928820637859970>  __Status__: ${statusText}

<:nwerdi:1476477455958278335>  Thanks for your patience!`,
      overview: (queueSize, queueLabel) =>
        `<a:dns_nwerdi:1477541213384081490>  **Waitlist Status**

<:dns_nwerdi:1486958411034656919><:dns_nwerdi:1480928820637859970> __Current Queue__: ${queueSize} ${queueLabel}
<:dns_clingfy_emoji:1484785493307687005><:dns_nwerdi:1480928820637859970> __Your Entry__: Not currently in waitlist

-# <:nwerdi:1476477455958278335> Tag us if you want to order!`
    },
    claimEvent: {
      error: (message) => `### <:poutsy:1476477591782428753> claimevent failed
-# ${message}`,
      event: ({ reward, hostId, details }) =>
        `<:dns_clingfy_emoji:1476592669697507338>﹒✿ ︵﹒ <:dns_bow_bnsify:1480915298293911593><:dns_bow_bnsify:1480915304661123145>
**claim event**﹒♡

<:clingfy_dns:1480928818041458792> reward: **${reward}**
<:dns_bnsify:1476592669697507338> first click wins — claim fast!
<:dns_bnsify:1476592669697507338> hosted by <@${hostId}>
${details ? `
<:dns_bnsify:1476592669697507338> notes: ${details}
` : ""}
<a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798>`,
      claimed: ({ reward, winnerId, hostId }) =>
        `<:dns_clingfy_emoji:1476592669697507338>﹒✿ ︵﹒ <:dns_bow_bnsify:1480915298293911593><:dns_bow_bnsify:1480915304661123145>
**event claimed!**﹒♡

<:clingfy_dns:1480928818041458792> winner: <@${winnerId}>
<:dns_bnsify:1476592669697507338> reward: **${reward}**
<:dns_bnsify:1476592669697507338> hosted by ${hostId ? `<@${hostId}>` : "staff"}

<:dns_bnsify:1476592669697507338> thank u for joining ♡
<a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798>`,
      posted: (targetChannel, reward) =>
        `### <:dns_clingfy_emoji:1476592669697507338> claim event posted
<:dns_bnsify:1476592669697507338> channel: ${targetChannel}
<:clingfy_dns:1480928818041458792> reward: **${reward}**`
    },
    guessNumber: {
      error: (message) => `### <:poutsy:1476477591782428753> guessnumber unavailable
-# ${message}`,
      set: ({ hostUser, upTo }) =>
        `### <:dns_clingfy_emoji:1476592669697507338> __guess number__ ♡

<:dns_clingfy_emoji:1476592669697507338> host: ${hostUser}
<:dns_clingfy_emoji:1476592669697507338> range: **1-${upTo}**
<:dns_clingfy_emoji:1476592669697507338> status: **game started**
-# type a number in this channel to guess

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
      ended: (hostUserId) =>
        `### <:dns_clingfy_emoji:1476592669697507338> __guess number__ ♡

<:dns_clingfy_emoji:1476592669697507338> status: **game ended**
<:dns_clingfy_emoji:1476592669697507338> host: <@${hostUserId}>

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    },
    embedDm: {
      error: (message) => `### <:poutsy:1476477591782428753> embed dm failed
-# ${message}`,
      prompt: (targetUser) =>
        `### <:dns_clingfy_emoji:1476592669697507338> embed dm builder
-# send your next message and i'll DM it as an embed
-# type \`cancel\` to abort
-# target user: ${targetUser}`,
      success: (targetUser) =>
        `### <:dns_clingfy_emoji:1476592669697507338> embed dm sent

<:dns_clingfy_emoji:1476592669697507338> sent to: ${targetUser}`
    },
    emoji: {
      error: (message) => `### <:poutsy:1476477591782428753> emoji steal failed
-# ${message}`,
      result: ({
        sourceGuild,
        targetGuild,
        attempted,
        created,
        skippedDuplicate,
        skippedNoSpace,
        failed,
        includeAnimated,
        replaceExisting,
        failSamples
      }) => {
        const failText =
          failSamples.length > 0
            ? `

-# fail samples:
${failSamples.map((entry) => `-# • ${entry}`).join("\n")}`
            : "";
        return (
          `### <:dns_clingfy_emoji:1476592669697507338> emoji __steal bulk__ ♡

<:dns_clingfy_emoji:1476592669697507338> source: **${sourceGuild.name}** (\`${sourceGuild.id}\`)
<:dns_clingfy_emoji:1476592669697507338> target: **${targetGuild.name}**
<:dns_clingfy_emoji:1476592669697507338> include animated: **${includeAnimated ? "yes" : "no"}**
<:dns_clingfy_emoji:1476592669697507338> replace existing: **${replaceExisting ? "yes" : "no"}**

<:dns_clingfy_emoji:1476592669697507338> attempted: **${attempted}**
<:dns_clingfy_emoji:1476592669697507338> created: **${created}**
<:dns_clingfy_emoji:1476592669697507338> skipped (duplicate): **${skippedDuplicate}**
<:dns_clingfy_emoji:1476592669697507338> skipped (no space): **${skippedNoSpace}**
<:dns_clingfy_emoji:1476592669697507338> failed: **${failed}**${failText}

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
        );
      }
    },
    // Builder-style command embeds
    giveaway: {
      active: ({
        prize,
        hostUser,
        endUnix,
        winnerCount,
        requirementsText,
        requiredRolesText,
        entryEmoji,
        extraEntriesText
      }) =>
        `╭︰<:dnsAPcrayons:1503058439599947958> ︰﹒꒰ **giveaway time **꒱
┆ *hosting a cute little giveaway for you guys*
┆ __prize__ : ${prize}
┆ __winners__ : ${winnerCount}
┆ __ends__ : <t:${endUnix}:R>
┆ __requirements__ : ${requirementsText}${requiredRolesText !== "none" ? ` | roles: ${requiredRolesText}` : ""}
╰ ︰<:dnsAPcrayons:1503058439599947958>︰good luck everyone !!

♡︶︶︶︶︶︶♡︶︶︶︶︶︶♡

<:dnsAPcrayons:1505072609501642782>  **how to enter**
> ✦ click ${entryEmoji} to enter
> ✦ do the requirements
> ✦ stay active in the server

<:dnsAPcrayons:1505072609501642782> **bonus entries**
${extraEntriesText === "none" ? "> none" : extraEntriesText
          .split("\n")
          .map((line) => `> ${line}`)
          .join("\n")}

♡︶︶︶︶︶︶♡︶︶︶︶︶︶♡

꒰ hosted by ꒱
> ${hostUser}`,
      ended: ({ winnerText, prizeName, hostId, giveawayId }) =>
        `# giveaway ended! <:clingfy_dns:1482551614446370846>
${winnerText} won the giveaway of __${prizeName}__

• Hosted by: <@${hostId}>
• Reroll Command: \`/giveaway reroll giveaway_id:${giveawayId}\``
    },
    stickyMessage: {
      success: (body) =>
        `### <:dns_clingfy_emoji:1476592669697507338> sticky __updated__ ♡

${body}

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
      error: (message) => `### <:poutsy:1476477591782428753> sticky failed
-# ${message}`,
      prompt: (targetChannel, mode) =>
        `### <:dns_clingfy_emoji:1476592669697507338> sticky builder
-# target channel: ${targetChannel}
-# mode: **${mode}**
-# paste the sticky text as your next message
-# spacing/new lines are kept exactly
-# type \`cancel\` to abort`,
      listLine: ({ index, channelMention, mode, buttonCount, preview }) =>
        `${index}. ${channelMention}
-# <:dns_clingfy_emoji:1476592669697507338> mode: **${mode}** • buttons: ${buttonCount} • preview: ${preview}`,
      listBody: (count, lines) =>
        `<:dns_clingfy_emoji:1476592669697507338> active sticky channels: **${count}**

${lines}`,
      added: (targetChannel, mode) =>
        `<:dns_clingfy_emoji:1476592669697507338> sticky set in ${targetChannel}
<:dns_clingfy_emoji:1476592669697507338> mode: **${mode}**
<:dns_clingfy_emoji:1476592669697507338> it will stay at the bottom and auto-refresh on new messages.`,
      removed: (targetChannel) => `<:dns_clingfy_emoji:1476592669697507338> removed sticky from ${targetChannel}`,
      buttonAdded: (buttonId, targetChannel, label) =>
        `<:dns_clingfy_emoji:1476592669697507338> added button \`${buttonId}\` in ${targetChannel}
<:dns_clingfy_emoji:1476592669697507338> label: **${label}**`,
      buttonRemoved: (buttonId, targetChannel) =>
        `<:dns_clingfy_emoji:1476592669697507338> removed button \`${buttonId}\` from ${targetChannel}`
    },
    threadTicketConfig: {
      error: (message) => `### <:poutsy:1476477591782428753> thread ticket config failed
-# ${message}`,
      configured: (summary) =>
        `### <:dns_clingfy_emoji:1476592669697507338> private thread tickets configured

${summary}`,
      current: (summary) =>
        `### <:dns_clingfy_emoji:1476592669697507338> private thread ticket config

${summary}`
    },
    order: {
      error: (message) => `### <:poutsy:1476477591782428753> order unavailable
-# ${message}`,
      card: ({
        customerMention,
        items,
        fastpass,
        paymentMethod,
        ticketChannelMention,
        statusEmoji
      }) =>
      `##   a little order ! <:hmphs:1569831472909525162><:bb:1567791873139937322><:hmphs:1569831509731442720>

 <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>

―﹒♡ **sweet customer**
꒰꒰﹒ lovely buyer : ${customerMention}
꒰꒰﹒ ticket number : ${ticketChannelMention}

―﹒♡ **little wishlist**
꒰꒰﹒ requested goodies :
-# ﹒ꘓꘓ ${items}

―﹒♡ **order treats**
꒰꒰﹒ order priority : ${fastpass}
꒰꒰﹒ payment type : ${paymentMethod}
꒰꒰﹒ order progress : ${statusEmoji}

 <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>`,
      waitlistPlaced: ({ customerMention, orderNumber, ordersAhead }) =>
        `︵ <a:bottle:1485784554097606777> ︵ ʚɞ <:dns_nwerdi:1482537803047899239> ʚɞ ︵ <a:bottle:1485784554097606777>︵ ʚɞ <:dns_nwerdi:1482537803047899239> ʚɞ
${customerMention} has placed an order  
thank you for your patience & support

<:nwerdi_dns:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_nwerdi:1486957880694407338> **waitlist** <:dns_bow_bnsify:1486960407414308925><:dns_bow_bnsify:1486960407414308925>

<:crayons:1495536266551492799>  **queue number**: ${orderNumber}  
<:crayons:1495536266551492799> **orders ahead of you**: ${ordersAhead}`,
      currentQueue: ({ orderNumber, ordersAhead }) =>
        `# current queue  <a:nwerdi_dns:1490186330150277160>
 ︵ <a:bottle:1485784554097606777> ︵ ʚɞ <:dns_nwerdi:1482537803047899239> ʚɞ ︵ <a:bottle:1485784554097606777>︵ ʚɞ <:dns_nwerdi:1482537803047899239> ʚɞ

<:crayons:1495536266551492799>   ⁞ **your order number**: ${orderNumber}
<:crayons:1495536266551492799>   ⁞ **orders ahead of you**: ${ordersAhead}

 ︵ <a:bottle:1485784554097606777> ︵ ʚɞ <:dns_nwerdi:1482537803047899239> ʚɞ ︵ <a:bottle:1485784554097606777>︵ ʚɞ <:dns_nwerdi:1482537803047899239> ʚɞ

<:dns_nwerdi:1493794114427289670>  ⁞ want it faster? (optional upgrade)
you can boost your spot anytime with fastpass

  <:dns_nwerdi:1481131126255915110>   soft fastpass — 48 hrs priority
 <:dns_nwerdi:1494188330588307527> pastel express — 24 hrs priority
  <:nwerdi_dns:1481144156939227136>   star rush — 3–6 hrs priority

 ︵ <a:bottle:1485784554097606777> ︵ ʚɞ <:dns_nwerdi:1482537803047899239> ʚɞ ︵ <a:bottle:1485784554097606777>︵ ʚɞ <:dns_nwerdi:1482537803047899239> ʚɞ

if you’d like to upgrade, just reply **fastpass pls**  <a:dns_nwerdi:1477541213384081490>
thank you for your patience, you’re so appreciated ♡`,
      finishedReceipt: ({ paymentMethod, orderDetails, total }) =>
`
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰<a:ccc:1567806888480083978>  __order receipt__ 

．꒰ <a:aa:1572873826553823353>**order completed!**
．꒰ <a:aa:1572873826553823353> __item__ -﹒${orderDetails}
．꒰ <a:aa:1572873826553823353> __total__ -﹒${total}
．꒰ <a:aa:1572873826553823353> __payment__ -﹒${paymentMethod}
．꒰ <a:aa:1572873826553823353> __status__ -﹒paid + completed
<:__:1567791778185347162> 
<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486>
`,
      vouchReminder: () =>
`
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720>

## ．꒰<a:ccc:1567806888480083978> __order completed !__

<:hmphs:1569834550996111420>  ．**thank you for ordering ♡**
please leave us a little vouch!

-# <:hmphs:1570317847765319690> ．use \`/vouch\` in this ticket 
-# <:hmphs:1570317847765319690> ．and fill out the prompts.

-# ♡ example:  
-#   \`/vouch\` : @/paciqii : __10/10__ : notes

<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>
`,
      update: (stage) => {
        const stageLower = String(stage || "").trim().toLowerCase();
        if (stageLower === "paid") {
          return (
  `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰<a:ccc:1567806888480083978>  __order status__ 
<:aa:1567791793758535731>．**queued** -﹒
your order has been added to the queue ♡`
          );
        }

        if (stageLower === "started") {
          return (
  `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰<a:ccc:1567806888480083978>  __order status__ 
<:aa:1567791793758535731>．**in progress** -﹒
your order is being made !`
          );
        }

        return (
`
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰<a:ccc:1567806888480083978>  __order completed__ 
<:aa:1567791793758535731>．your order has been finished and successfully delivered
`
        );
      }
    },
    roleAll: {
      intro: () =>
        [
          "### Mass autorole",
          "",
          "1. Open the **role menu** and pick **one or more roles** (up to 25).",
          "2. Press **Confirm & run** on the next screen — the dropdown alone does not start the job.",
          "",
          "Those roles will be added to **every member** (bots skipped). Already-assigned roles are skipped."
        ].join("\n"),
      preview: (roleNamesText) =>
        [
          "<:dns_clingfy_emoji:1476592669697507338> **Final check before running**",
          "",
          `**Roles to add:** ${roleNamesText}`,
          "",
          "This will add these roles to **every member** in the server (bots excluded).",
          "",
          "Tap **Confirm & run** to start, or **Cancel**."
        ].join("\n"),
      cancelled: () => "**Cancelled.** Run `/roleall` again if you change your mind.",
      progress: ({ title, bar, pct, done, total, ok, fail, roleSummary }) =>
        [
          `**${title}**`,
          "",
          `\`${bar}\` **${pct}%**`,
          "",
          `**Members** — ${total === 0 && pct === 0 ? "��" : `${done} / ${total}`}`,
          `**Succeeded** — ${ok} · **Failed** — ${fail}`,
          "",
          `**Roles** — ${roleSummary}`
        ].join("\n")
    },
    embed: {
      error: (message) => `### <:poutsy:1476477591782428753> embed failed
-# ${message}`,
      success: (targetChannel) =>
        `### <:dns_clingfy_emoji:1476592669697507338> custom embed posted ♡

<:dns_clingfy_emoji:1476592669697507338> channel: ${targetChannel}

<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`,
      prompt: (targetChannel) =>
        `### <:dns_clingfy_emoji:1476592669697507338> embed builder
-# please paste what should be in the embed as your next message
-# the pasted text becomes the embed content exactly
-# use the image upload option, or attach an image / GIF to that next message
-# type \`cancel\` to abort
-# target channel: ${targetChannel}`,
      editorPanel: (targetChannel, draft) =>
        `### <:dns_clingfy_emoji:1476592669697507338> embed preview panel
-# target channel: ${targetChannel}
-# footer: ${draft.footer ? "set" : "none"}
-# timestamp: ${draft.timestamp ? "on" : "off"}
-# image / GIF: ${draft.image ? "attached" : "none"}
-# use the buttons below, then click save`,
      canceled: () => `### <:poutsy:1476477591782428753> embed canceled
-# no embed was posted`
    },
    verifyPanel: {
      panel: () =>
        `<:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338> <:dnspoutsy:1481131126255915110> <:dns_bow_bnsify:1480915298293911593><:dns_bow_bnsify:1480915304661123145> <:dnspoutsy:1481142331913666693>


<:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338> <a:dns_bnsify:1490186347158438100> ˒ **__welcome to .gg/wishie__**  
-# <:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338>    please verify below to gain access

<:dns_bnsify:1476592669697507338> ♡  make sure to read everything carefully 
<:dns_bnsify:1476592669697507338><:dns_bnsify:1476592669697507338> ⁞ <:clingfy_dns:1480928820637859970>then verify to unlock the server  

<:dns_bnsify:1476592669697507338> ♡  by verifying, you agree to our rules 
<:dns_bnsify:1476592669697507338><:s=:1476592669697507338> ⁞ <:clingfy_dns:1480928820637859970>thank you & enjoy your stay <a:dns_bnsify:1488603962562187385> 

<:dns_bnsify:1476592669697507338> <a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798>`
    }
  }
};

const EMBED_COPY = EMBED_BUILDER;

// Plain-text builder content
const PLAIN_TEXT_BUILDER = {
  core: {
    welcomeDm: MEMBER_WELCOME_DM_TEXT,
    ticketIntentPrompt: TICKET_INTENT_PROMPT_TEXT,
    ticketFormFillPrompt: TICKET_FORM_FILL_PROMPT_TEXT,
    ticketCompliance: TICKET_COMPLIANCE_TEXT,
    ticketPanelMenu: {
      placeholder: "◞ ° tιckᥱt typᥱ . .",
      options: {
        ugc_services: {
          label: " ◞ commissions. . ︶ ୨ৎ ࣪ ·",
          description: "⸝⸝﹒custom UGCs, accessories, maps & graphics!﹒♡꒱",
          emoji: "<:hmphs:1570317847765319690>"
        },
        discord_services: {
          label: " ◞ purchases. . ︶ ୨ৎ ࣪ ·",
          description: "⸝⸝﹒currency, game items, Discord products & premades!﹒♡꒱",
          emoji: "<:hmphs:1570317908138135603>"
        },
        goodies_support: {
          label: " ◞ support. . ︶ ୨ৎ ࣪ ·",
          description: "⸝⸝﹒reports, booster perks, asset packs & help!﹒♡꒱",
          emoji: "<:hmphs:1570317847765319690>"
        }
      }
    },
    ticketTosButton: {
      label: "◞ ° accept . .",
      emoji: "<:hmphs:1570317847765319690>"
    },
    ticketAcceptedPrompts: TICKET_ACCEPTED_START_PROMPTS,
    ticketFormAutoresponders: {
      ugc_services: UGC_SERVICES_FORM_TEXT,
      discord_services: DISCORD_SERVICES_FORM_TEXT,
      goodies_support: GOODIES_SUPPORT_FORM_TEXT
    },
    revisionRequest: REVISION_REQUEST_TEXT,
    ugcForm: UGC_FORM_TEXT
  },
  commands: {
    warnDm: ({ moderatorUser, reason }) =>
      `You have been **warned** **!**
 **for**: ${reason}

 **by**:  ${moderatorUser}   


 Next time, follow the ${SERVER_RULES_LINK}`,
    rawText: {
      inGuildOnly: "This command only works in a server.",
      noPermission: "Only owners can use this command.",
      invalidChannel: "Please choose a valid text channel.",
      emptyText: "Text cannot be empty.",
      sent: (targetChannel) => `Sent your text in ${targetChannel}.`,
      sendFailed: "I couldn't send the message to that channel. Check my channel permissions."
    },
    imageText: {
      inGuildOnly: "This command only works in a server.",
      invalidAttachment: "Please upload a valid image attachment.",
      invalidChannel: "Please choose a valid text channel.",
      sent: (targetChannel) => `Sent your image in ${targetChannel}.`,
      sendFailed: "I couldn't send the image to that channel. Check my channel permissions."
    },
    link: {
      sent: (targetUser) => `Sent the link to ${targetUser} in DMs.`
    },
    payInfo: {
      noPermission: "You do not have permission to use this command.",
      sendFailed: (targetChannel) => `I couldn't send the payment agreement to ${targetChannel}. Check my channel permissions.`,
      sent: (targetChannel) => `Sent payment agreement to ${targetChannel}.`,
      buttons: {
        paypal: {
          label: "◞ ° paypal . .",
          emoji: "<:ddnsPP:1578259379197706250>"
        },
        cashapp: {
          label: "◞ ° cashapp . .",
          emoji: "<:ddnsCA:1578259412420927579>"
        },
        robux: {
          label: "◞ ° robux . .",
          emoji: "<:ddnsRBX:1578259288470593649>"
        },
        apple_pay: {
          label: "◞ ° apple pay . .",
          emoji: "<:ddnsAP:1578259347497164912>"
        }
      }
    },
    help: {
      buttons: {
        general: "GENERAL",
        utility: "UTILITY",
        admin: "ADMIN"
      }
    },
    stock: {
      inGuildOnly: "This command only works in a server.",
      emptyEdit: "Please add the new robux stock text in the `edit` option.",
      noPermission: "You do not have permission to edit stock.",
      saveFailed: "Could not save the robux stock to database.",
      defaultRobuxText: "No robux stock has been listed yet.",
      updatedLine: (userId, updatedAtMs) => {
        if (!userId || !updatedAtMs) {
          return "-# stock has not been updated yet";
        }

        return `-# updated by <@${userId}> <t:${Math.floor(updatedAtMs / 1000)}:R>`;
      }
    },
    staffActivity: {
      inGuildOnly: "This command only works in a server.",
      otherUserRequiresAdmin: "Only admins can view another staff member's activity card.",
      notTrackedStaff: (targetUser) => `${targetUser} is not a tracked staff member for activity stats.`,
      loadFailed: "I couldn't load the staff activity stats right now."
    },
    staffPoints: {
      inGuildOnly: "This command only works in a server."
    },
    staffLeaderboard: {
      inGuildOnly: "This command only works in a server.",
      noTrackedStaff: "No tracked staff members were found for the leaderboard yet.",
      loadFailed: "I couldn't load the staff leaderboard right now.",
      noWeeklyActivity: "no weekly activity tracked yet",
      noOverallActivity: "no overall staff activity tracked yet"
    },
    vouch: {
      inGuildOnly: "This command only works in a server.",
      ticketOnly: "Use /vouch inside your order ticket.",
      ticketOwnerOnly: "Only the ticket opener can submit the vouch from this ticket.",
      invalidProof: "Proof must be an image attachment.",
      invalidReview: "Please write a real review using words or numbers. Symbols or decorative characters alone are not allowed.",
      invalidOrderDetails: "I couldn't find a real order name for this vouch. The order details must use words or numbers before a vouch can be posted.",
      claimRequired: "Please wait until the creator/owner has claimed your ticket before using /vouch.",
      orderNotFinished: "Please wait until your order has been marked finished before using /vouch.",
      no_customer_role:
        "You need the customer role before you can submit a vouch here.",
      unknownCreator:
        "I couldn't tell who completed this order yet. Ask staff to claim the ticket first.",
      invalidCreator: "That creator is not configured right now.",
      invalidCreatorChannel: () => "The shared vouch channel is missing or invalid right now.",
      sendFailed: "I couldn't send the vouch to the shared vouch channel.",
      submitted: ({ targetChannel, creatorLabel, vouchNumber }) =>
        `Sent your vouch to ${targetChannel} for ${creatorLabel} • ${String(vouchNumber).padStart(4, "0")}.`,
      sent: (targetChannel, creatorLabel) => `Sent your vouch to ${targetChannel} for ${creatorLabel}.`,
      routedByClaim: (creatorLabel, targetChannel) => `This ticket is claimed by ${creatorLabel}, so I sent your vouch to ${targetChannel}.`,
      creators: {}
    },
    vouchCounter: {
      inGuildOnly: "This command only works in a server.",
      invalidCreator: "That creator is not configured right now.",
      sharedChannelMissing: "The shared vouch channel is missing or invalid right now.",
      invalidEntryFields: (fields) =>
        `Please use real words or numbers for: **${fields.join(", ")}**. Symbols or decorative characters alone are not allowed.`,
      invalidFile: "Please upload a valid `.txt` or `.json` file.",
      preview: (channelName) => `Preview channel name: \`${channelName}\``,
      updated: (count) => `Shared vouch total is now **${String(count).padStart(4, "0")}**.`,
      updateFailed: "I couldn't update the vouch counter. The existing channel total was left unchanged.",
      creatorUpdated: (creatorLabel, creatorCount, sharedCount) =>
        `${creatorLabel}'s personal vouch total is now **${String(creatorCount).padStart(4, "0")}**. Shared total: **${String(sharedCount).padStart(4, "0")}**.`,
      importStarted: (count, delayMs, targetChannelName = null) =>
        targetChannelName
          ? `Import started for **${count}** vouch(es). Reposting is running with a **${delayMs}ms** delay between posts. Channel will be renamed to **${targetChannelName}** shortly.`
          : `Import started for **${count}** vouch(es). Reposting is running with a **${delayMs}ms** delay between posts.`,
      importProgress: (processed, total) => `Import in progress: **${processed}/${total}** vouch(es) finished.`,
      restoreStarted: (count, delayMs) =>
        `Restore started for **${count}** saved vouch(es). Reposting is running with a **${delayMs}ms** delay between posts.`,
      restoreProgress: (processed, total) => `Restore in progress: **${processed}/${total}** vouch(es) finished.`,
      imported: (count, countOnly) =>
        countOnly
          ? `Imported **${count}** vouch(es) into the database and updated the totals without reposting them.`
          : `Imported and posted **${count}** vouch(es).`,
      synced: (count) => `Synced **${count}** shared vouch message(s) into the database.`,
      restored: (count) => `Restored **${count}** saved vouch(es) into the shared channel.`,
      nothingToRestore: "There were no saved vouches that needed restoring.",
      parseFailed: "I couldn't read that file or its vouch entries."
    },
    vouchEmbed: {
      inGuildOnly: "This command only works in a server.",
      buttonLabel: "Go To Vouch Channel",
      sent: "Vouch reminder embed sent."
    },
    ugcDrop: {
      invalidLink1: "Invalid link 1. Please provide a valid `http://` or `https://` URL.",
      invalidChannel: "Please select a text channel.",
      invalidPhoto: "The `photo` option must be a PNG, JPG, GIF, WEBP, BMP, or AVIF image.",
      photoDownloadFailed: "I couldn't save that uploaded image or GIF.",
      sent: (targetChannel, linkCount) => `Sent UGC drop to ${targetChannel} with ${linkCount} link(s).`,
      sendFailed: "I couldn't send the embed to that channel. Check my channel permissions."
    },
    customDrop: {
      inGuildOnly: "This command only works in a server.",
      invalidChannel: "Please select a text channel.",
      invalidImage: "Please upload a PNG, JPG, GIF, WEBP, BMP, or AVIF image.",
      imageDownloadFailed: "I couldn't save that uploaded image or GIF.",
      tooManyLinks: (maximum) => `Please include no more than ${maximum} links.`,
      invalidLinkLine: (lineNumber) =>
        `Link ${lineNumber} is invalid. Use \`label | https://link.com\`; separate multiple links with \`;;\`.`,
      tooLong: "That custom drop is too long after its links are added. Shorten the message or links.",
      extraEmbedLimit: (maximum) => `You can add up to ${maximum} extra embeds around the main embed.`,
      editorTimedOut: "The custom drop editor timed out without sending anything.",
      editorExpired: "This custom drop editor expired or belongs to someone else. Run `/customdrops` again.",
      embedNoLongerExists: "That added embed no longer exists. Reopen it from the current editor dropdown.",
      emptyDraft: "Add a plain message, main embed, extra embed, link, or image before sending.",
      modalTimedOut: "That editor box timed out. Use the editor button again when ready.",
      canceled: "Custom drop canceled. Nothing was sent.",
      buttons: {
        editPlain: "plain message",
        editMain: "edit main",
        editLinks: "links",
        addAbove: "add above",
        addBelow: "add below",
        editExtra: "re-edit or remove an added embed",
        uploadImage: "add image/GIF",
        replaceImage: "replace image/GIF",
        removeImage: "remove image",
        pingsOn: "pings: on",
        pingsOff: "pings: off",
        send: "send",
        cancel: "cancel"
      },
      modal: {
        plainTitle: "Edit Plain Message",
        mainTitle: "Edit Main Embed",
        extraTitle: "Add Extra Embed",
        editExtraTitle: "Edit Extra Embed",
        linksTitle: "Edit Main Embed Links",
        imageTitle: "Upload Image or GIF",
        plainLabel: "Plain message (empty removes it)",
        mainLabel: "Main embed (empty removes it)",
        linksLabel: "label | URL; separate links with ;;",
        extraLabel: "Extra embed (empty removes when editing)",
        imageLabel: "Image or animated GIF",
        imageDescription: "Upload one PNG, JPG, GIF, WEBP, BMP, or AVIF file."
      },
      sent: (targetChannel, linkCount, extraEmbedCount, pingEnabled) =>
        `Sent custom drop to ${targetChannel}${linkCount ? ` with ${linkCount} link(s)` : ""}${
          extraEmbedCount ? ` and ${extraEmbedCount} extra embed(s)` : ""
        }. Pings were ${pingEnabled ? "on" : "off"}.`,
      sendFailed: "I couldn't send the custom drop to that channel. Check my channel permissions. The editor is still open."
    },
    unentry: {
      inGuildOnly: "This command only works in a server.",
      noPermission: "You do not have permission to manage giveaways.",
      notFound: "No active giveaway found. Use this command in the giveaway channel, or pass `giveaway_id`.",
      ended: "That giveaway already ended.",
      notEntered: (targetUser) => `${targetUser} is not currently entered in that giveaway.`,
      genericFailure: "Could not remove that entry right now.",
      removed: ({ targetUser, giveawayMessageId, removedTickets }) =>
        `Removed ${targetUser} from giveaway \`${giveawayMessageId}\` (**${removedTickets}** ${removedTickets === 1 ? "entry" : "entries"} removed). ` +
        "They can enter again now."
    },
    // Plain-text replies, button labels, and builder controls
    giveaway: {
      buttons: {
        enter: "Enter",
        ended: "Ended",
        entries: (count) => `Entries: ${count}`
      },
      defaults: {
        none: "none",
        configuredRequiredRoles: "configured required roles",
        unknownPrize: "unknown prize"
      },
      inGuildOnly: "This command only works in a server.",
      noPermission: "You do not have permission to manage giveaways.",
      invalidEntryButton: "This giveaway entry button is invalid.",
      noLongerActive: "This giveaway is no longer active.",
      alreadyEnded: "This giveaway already ended.",
      requiredRoles: (requiredMentions) =>
        `You need one of these roles to enter: ${requiredMentions || "configured required roles"}.`,
      alreadyEntered: (existing) =>
        `You're already entered with **${existing}** ${existing === 1 ? "entry" : "entries"}.`,
      entered: (tickets) =>
        `You're entered with **${tickets}** ${tickets === 1 ? "entry" : "entries"}.`,
      noValidEntries: (prize) => `Giveaway ended for **${prize}** — no valid entries.`,
      rerollNotFound: "Ended giveaway not found for that `giveaway_id`.",
      noEligibleEntrants: "No eligible entrants left to reroll.",
      rerollFailed: "Reroll failed. Try again.",
      invalidDuration: "Invalid duration. Use 10s up to 20d (examples: `30m`, `2h`, `1d`).",
      emptyPrize: "Prize cannot be empty.",
      bonusRoleMismatch:
        "Each bonus role must have matching entries (use role + entries for slot #1, #2, and #3).",
      duplicateBonusRole: "Each bonus role must be unique.",
      invalidColor: "Invalid color. Use a 6-digit hex like `#171717`.",
      invalidThumbnail: "`thumbnail` must be an image attachment.",
      invalidImage: "`image` must be an image attachment.",
      createdDm: ({ prize, giveawayId, rerollCommand }) =>
        `Giveaway created successfully.
Prize: **${prize}**
Giveaway ID: \`${giveawayId}\`
Reroll command: \`${rerollCommand}\``,
      posted: (endUnix, dmSent) =>
        `Giveaway posted and will end <t:${endUnix}:R>. ${dmSent ? "I DMed you the giveaway ID." : "I couldn't DM you."}`
    },
    stickyMessage: {
      choices: {
        raw: "Raw text",
        embed: "Embed"
      },
      emptyPreview: "(empty)",
      inGuildOnly: "This command only works in a server.",
      unresolvedTargetChannel: "Could not resolve target channel.",
      unreadableFollowupChannel: "I can't read follow-up messages in this channel type.",
      noStickies: "<:dns_clingfy_emoji:1476592669697507338> no sticky messages are set yet.",
      timedOutWaiting: "Timed out waiting for your sticky text.",
      canceled: "Sticky builder canceled.",
      emptyContent: "Sticky message content cannot be empty.",
      tooLong: (maxLength, mode) =>
        `Sticky message is too long. Max length is ${maxLength} characters for ${mode} mode.`,
      saveFailed: "Failed saving sticky message to database.",
      setStickyFirst: "Set a sticky in that channel first with `/stickymessage add`.",
      invalidButtonId: "Invalid `button_id`. Use letters/numbers/-/_ only.",
      invalidUrl: "Invalid URL. Use a full `http://` or `https://` link.",
      duplicateButton: (buttonId) => `A button with id \`${buttonId}\` already exists in that channel.`,
      maxButtons: "Maximum 10 sticky buttons per channel.",
      saveButtonFailed: "Failed saving sticky button to database.",
      missingSticky: "No sticky message exists in that channel.",
      missingStickyButton: (buttonId) => `No button with id \`${buttonId}\` was found in that sticky.`,
      updateButtonsFailed: "Failed updating sticky buttons in database."
    },
    threadTicketConfig: {
      openButton: "ORDER",
      notSet: "not set",
      none: "none",
      panelSent: (targetChannel) => `Thread ticket panel sent to ${targetChannel}.`,
      inGuildOnly: "This command only works in a server.",
      panelChannelMustBeText: "`panel_channel` must be a text channel.",
      threadParentMustBeText: "`thread_parent_channel` must be a normal text channel.",
      transcriptMustBeText: "`transcript_channel` must be a text channel.",
      missingConfig: "No private thread ticket config found. Use `/threadticketconfig set`.",
      invalidPanelChannel: "Configured panel channel is missing or invalid.",
      unknownSubcommand: "Unknown subcommand."
    },
    ticketTos: {
      inGuildOnly: "This command only works in a server.",
      invalidTicketChannel: "Use this in a ticket channel, or choose a valid ticket in the channel option.",
      sendFailed: "I couldn't resend the TOS prompt in that ticket.",
      sent: (targetChannel) => `Resent the TOS prompt in ${targetChannel} and pinged the ticket opener.`,
      sentNoPing: (targetChannel) => `Resent the TOS prompt in ${targetChannel}.`
    },
    order: {
buttonEmoji: "<:hmphs:1570317847765319690>",
      receiptButtonEmoji: "<:hmphs:1570317847765319690>",
      selectOptionEmojis: {
        paid: "<:ii:1572872353908527224>",
        started: "<:hmphs:1570317847765319690>",
        finished: "<:hmphs:1569830515345858662>",
        waitlist: "<:hmphs:1569830515345858662>"
      },
      selectPlaceholder: "choose queue update",
      buttons: {
        paid: "◞ ° noted . .",
        started: "◞ ° working . .",
        finished: "◞ ° finished . .",
        waitlist: "waitlist",
        buyer: "◞ ° buyer . .",
        vouch: "◞ ° vouch . ."
      },
      states: {
        addedToQueue: "added to queue",
        noted: "noted",
        started: "started",
        finished: "finished",
        pending: "pending",
        pendingWithHash: "#pending",
        unknownCustomer: "Unknown customer",
        genericUser: "the user",
        notAvailable: "N/A"
      },
      stageDisplay: (stage) => {
        const stageLower = String(stage || "").trim().toLowerCase();
        if (stageLower === "paid") return "noted";
        return stageLower || "update";
      },
      statusFromStage: (stage) => {
        const stageLower = String(stage || "").trim().toLowerCase();
        if (stageLower === "paid") return "noted";
        if (stageLower === "started") return "work in progress";
        if (stageLower === "finished") return "finished";
        return "noted";
      },
      buttonInGuildOnly: "This button only works in a server.",
      customerOnly: "This button is only for the order customer.",
      missingMember: "Could not resolve your member profile in this server.",
      buyerRoleMissing: "Buyer role is not configured correctly.",
      buyerRoleExists: (role) => `You already have the buyer role: ${role}`,
      buyerRoleAssignFailed: "I couldn't assign the buyer role. Please contact staff.",
      buyerRoleGranted: (role) => `Buyer role granted: ${role}`,
      waitlistMissingTicketChannel: "Ticket channel was not provided on this waitlist card.",
      waitlistInvalidTicketChannel: "Configured ticket channel no longer exists or is not text-based.",
      queuePosted: (ticketChannel) => `Posted current queue in ${ticketChannel}.`,
      unknownActionButton: "Unknown order action button.",
      missingControlRole: (requiredRolesText) =>
        `You need one of these staff roles to use this button: ${requiredRolesText}.`,
      cardManagerOnly: "Only the queue-card maker or an admin can use these buttons.",
      updateMissingTicketChannel: "Ticket channel was not provided on this order card.",
      updateInvalidTicketChannel: "Configured ticket channel no longer exists or is not text-based.",
      finishedSent: (ticketChannel, targetUserId, dmSent) =>
        targetUserId && !dmSent
          ? `Sent finished update in ${ticketChannel}. Could not DM <@${targetUserId}>.`
          : `Sent finished update in ${ticketChannel}${targetUserId ? ` and DMed <@${targetUserId}>.` : "."}`,
      startedQueueWarning: " Queue entry was not saved to database; check MongoDB connection/config.",
      finishedQueueWarning:
        " I couldn't save the completed order details, so the queue card was left in place. Check the database connection before trying again.",
      updateSent: (stageDisplay, ticketChannel, writeWarning = "") =>
        `Sent ${stageDisplay} update in ${ticketChannel}.${writeWarning}`,
      invalidTicketChannel: "Please choose a valid ticket text channel.",
      commandChannelOnly: (panelChannelId) =>
        `Use \`/order\` in <#${panelChannelId}>. The queue card will be posted in the queue channel.`,
      missingPanelChannel: (panelChannelId) =>
        `Order panel channel <#${panelChannelId}> is missing or invalid.`,
      invalidOrderFields: (fields) =>
        `Please use real words or numbers for: **${fields.join(", ")}**. Symbols or decorative characters alone are not allowed.`,
      orderSent: (orderPanelChannel, ticketChannel, { pinned = true, saved = true } = {}) =>
        `Sent order embed to ${orderPanelChannel} and linked it to ${ticketChannel}.${
          pinned ? " It was pinned." : " I couldn't pin it; check my Manage Messages permission or the channel's pin limit."
        }${saved ? "" : " I couldn't save its hidden receipt details; check the database connection."}`
    },
    roleAll: {
      placeholder: "Choose roles → then confirm below",
      buttons: {
        confirm: "Confirm & run",
        cancel: "Cancel"
      },
      footers: FOOTER_COPY.roleAll,
      titles: {
        preparing: "Preparing…",
        applying: "Applying roles…",
        complete: "Autorole complete"
      },
      inGuildOnly: "This command can only be used in a server.",
      onlyInServer: "This only works in a server.",
      missingManageRoles: "I need **Manage Roles** permission.",
      noAssignableRoles:
        "No assignable roles selected. Skip @everyone, integration/managed roles, and roles above my highest role.",
      missingGuild: "Could not resolve the server. Try again in a guild channel.",
      expiredConfirm:
        "This confirm button is out of date or doesn’t match your session. Run `/roleall` again and pick roles."
    },
    embed: {
      buttons: {
        footer: "set footer",
        timestampOn: "timestamp: on",
        timestampOff: "timestamp: off",
        save: "save",
        cancel: "cancel"
      },
      modal: {
        title: "Set Embed Footer",
        footerLabel: "Footer (leave empty to remove)"
      },
      inGuildOnly: "This command only works in a server.",
      invalidChannel: "Please choose a valid text channel.",
      unreadableFollowupChannel: "I can't read follow-up messages in this channel type.",
      timedOutWaiting: "Timed out waiting for your pasted embed text.",
      canceled: "Embed builder canceled.",
      emptyPastedText: "Your pasted embed text was empty.",
      descriptionTooLong: "Embed text is too long. Max description length is 4096 characters.",
      invalidImage: "The `image` option must be a PNG, JPG, GIF, WEBP, BMP, or AVIF image.",
      imageDownloadFailed: "I couldn't save that uploaded image or GIF.",
      editorTimedOut: "Embed editor timed out. Run /embed again when ready.",
      footerTimedOut: "Footer input timed out.",
      sendFailed: "I couldn't send that embed to the selected channel."
    },
    ugc: {
      sentDescription: "Send the UGC order form layout."
    },
    verifyPanel: {
      buttons: {
        tos: "TOS",
        verify: "VERIFY"
      },
      inGuildOnly: "This button only works in a server.",
      missingMember: "Could not resolve your member profile in this server.",
      missingRole: "Verify role is not configured correctly.",
      alreadyVerified: (role) => `You are already verified: ${role}`,
      assignFailed: "I couldn't assign the verify role. Please contact staff.",
      verified: (role) => `Verified successfully. Role granted: ${role}`
    },
    claimEvent: {
      buttons: {
        claim: "claim",
        claimed: "claimed"
      }
    },
    remind: {
      inGuildOnly: "This command only works in a server.",
      ticketOnly: "Use /remind inside a ticket.",
      staffOnly: "Only ticket staff can use this command.",
      ownerMissing: "I couldn't find the ticket opener for this ticket."
    },
    revision: {
      inGuildOnly: "This command only works in a server.",
      ticketOnly: "Use /revision inside a ticket.",
      staffOnly: "Only ticket staff can use /revision."
    },
    fastpass: {
      inGuildOnly: "This command only works in a server.",
      ticketOnly: "Use `.fastpass` inside an open item or comm ticket.",
      staffOnly: "Only ticket staff can use `.fastpass`."
    },
    claim: {
      inGuildOnly: "This command only works in a server.",
      ticketOnly: "Use /claim inside an order ticket.",
      claimed: (user) => [
        "<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720>",
        "## ．꒰ <a:ccc:1567806881785839746> __ticket claimed !__",
        `-# <:__:1567791778185347162>꒰   hii ${user} !`,
        "-# <:__:1567791778185347162>꒰   your ticket has been claimed",
        "_ _ <:__:1567791778185347162> ﹒    ﹒    ﹒    ﹒    ﹒    ﹒  ﹒"
      ].join("\n"),
      alreadyClaimed: "This ticket is already claimed by you.",
      reassigned: (user) => `Ticket reassigned to ${user}.`
    },
    ticketClose: {
      inGuildOnly: "This command only works in a server.",
      ticketOnly: "Use /ticketclose inside a ticket, or choose a valid ticket channel.",
      staffOnly: "Only ticket staff can use /ticketclose.",
      invalidTarget: "Please choose a valid ticket channel.",
      sendFailed: "I couldn't post the close notice in that ticket.",
      deleteFailed: "I couldn't delete that ticket. Please check my channel permissions.",
      queuedCurrent: "Ticket close queued for this ticket.",
      queuedTarget: (targetChannel) => `Ticket close queued for ${targetChannel}.`,
      closing: "Closing ticket in 3 seconds...",
      closingWithReason: (userMention, reason) => `Ticket closed by ${userMention}.\nReason: ${reason}`
    },
    ticketCounter: {
      inGuildOnly: "This command only works in a server.",
      adminOnly: "Only admin can use /ticketcounter.",
      invalidNumber: "Please use a valid ticket counter number.",
      saveFailed: "I couldn't save that ticket counter right now.",
      saved: (label, count) => `Set ${label} ticket counter to **${count}**.`
    },
    ticketStatus: {
      schedulePanel: TICKET_STATUS_SCHEDULE_PANEL_TEXT,
      statusPanel: TICKET_STATUS_PANEL_TEXT,
      defaultChannelId: SERVER_CONFIG.channels.ticketStatus,
      statusOptions: {
        acceptingOrders: "Accepting Orders",
        workingOnOrders: "Working on Orders",
        uploadDay: "Upload Day",
        replyingToTickets: "Replying to Tickets",
        offline: "Offline",
        ordersClosed: "Orders Closed"
      },
      inGuildOnly: "This command only works in a server.",
      staffOnly: "Only the configured creators or an admin can use /ticketstatus.",
      adminOnly: "Only admin can use this part of /ticketstatus.",
      invalidCreator: "Please choose a valid creator.",
      creatorRequired: "Please choose which creator you want to update.",
      panelMissing: "There is no saved ticket status panel yet. Run `/ticketstatus panel` first.",
      panelChannelMissing: "The saved status channel is missing or invalid.",
      invalidChannel: "Please choose a valid text channel for the status panel.",
      ticketsClosed: (statusChannel) =>
        statusChannel
          ? `Tickets are currently closed right now. Please check ${statusChannel} for updates.`
          : "Tickets are currently closed right now. Please check the status channel for updates.",
      ticketTypeClosed: (ticketTypeLabel, statusChannel) =>
        statusChannel
          ? `${ticketTypeLabel} tickets are currently closed right now. Please check ${statusChannel} for updates.`
          : `${ticketTypeLabel} tickets are currently closed right now. Please check the status channel for updates.`,
      statusSavedWhileClosed:
        "Your status was saved, but the panel will still show **Orders Closed** until tickets are reopened."
    },
  }
};

const PLAIN_TEXT_COPY = PLAIN_TEXT_BUILDER;

module.exports = {
  COMMAND_META,
  EMBED_BUILDER,
  EMBED_COPY,
  PLAIN_TEXT_BUILDER,
  PLAIN_TEXT_COPY,
  MEMBER_WELCOME_DM_TEXT,
  MEMBER_DIARY_RULES_TEXT,
  MAIN_TICKET_PANEL_TEXT,
  THREAD_TICKET_PANEL_TEXT,
  NEW_ORDER_TEXT,
  FASTPASS_OPTIONS_TEXT,
  SUPPORT_TICKET_WELCOME_TEXT,
  TICKET_STATUS_SCHEDULE_PANEL_TEXT,
  TICKET_STATUS_PANEL_TEXT,
  TICKET_TOS_ACCEPTED_MARKER,
  TICKET_TOS_TEXT,
  TICKET_ACCEPT_REMINDER_TEXT,
  TICKET_ACCEPTED_START_PROMPTS,
  UGC_SERVICES_FORM_TEXT,
  COMS_SERVICES_MENU_TEXT,
  COMS_SERVICE_OPTIONS,
  COMS_SERVICE_LAYOUTS,
  DISCORD_SERVICES_FORM_TEXT,
  GOODIES_SUPPORT_FORM_TEXT,
  SUPPORT_SERVICES_MENU_TEXT,
  SUPPORT_SERVICE_OPTIONS,
  SUPPORT_SERVICE_LAYOUTS,
  ORDER_FORM_COPY_PROMPT_TEXT,
  DISCORD_SERVICES_MENU_TEXT,
  DISCORD_SERVICE_OPTIONS,
  DISCORD_SERVICE_LAYOUTS,
  REVISION_PREVIEW_EMBED_TEXT,
  REVISION_REQUEST_TEXT,
  TICKET_INTENT_PROMPT_TEXT,
  TICKET_FORM_FILL_PROMPT_TEXT,
  TICKET_COMPLIANCE_TEXT,
  UGC_FORM_MARKERS,
  UGC_FORM_TEXT,
  PAYMENT_AGREEMENT_TEXT,
  PAYMENT_ORDER_WAIT_TEXT,
  PAYMENT_METHOD_CONFIG,
  buildPaymentReceiptText,
  PAYMENT_CONFIRM_TEXT
};