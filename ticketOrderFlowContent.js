const { SERVER_CONFIG } = require("../config/server");

const TRADE_CHANNEL_MENTION = SERVER_CONFIG.channels.trade
  ? `<#${SERVER_CONFIG.channels.trade}>`
  : "*(trade channel not configured)*";

function normalizeBlock(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .trim();
}

function fillTemplate(template, values = {}) {
  return normalizeBlock(template).replace(/\{(\w+)\}/g, (_, key) => {
    const value = values[key];
    return value === null || value === undefined ? "" : String(value);
  });
}

const EDITABLE_TICKET_ORDER_FLOW_TEXT = {
  buttons: {
    format: "order format",
    done: "◞ ° done . .",
    addMore: "◞ ° add more? . .",
    accept: "◞ ° accept . .",
    deny: "◞ ° deny . .",
    redo: "◞ ° redo . .",
    wait: "◞ ° wait . .",
    paid: "◞ ° paid . .",
    confirm: "◞ ° confirm . ."
  },
  buttonEmojis: {
done: "<:hmphs:1570317847765319690>",
    addMore: "<:hmphs:1570317847765319690>",
    accept: "<:hmphs:1570317847765319690>",
    deny: "<:hmphs:1570317847765319690>",
    redo: "<:hmphs:1570317847765319690>",
    wait: "<:hmphs:1570317847765319690>",
    paid: "<:hmphs:1570317847765319690>",
    confirm: "<:hmphs:1570317847765319690>"
  },
  paymentMethodOptionEmojis: {
paypal: "<:ddnsPP:1578259379197706250>",
cashapp: "<:ddnsCA:1578259412420927579>",
apple_pay: "<:ddnsAP:1578259347497164912>",
robux: "<:ddnsRBX:1578259288470593649>",
giftcards: "<:ddnsGF:1578259249921003631>",
trade: "<:hmphs:1570317847765319690>"
  },

  paymentMethodRows: {
    robux: "♡﹕꒰ robux﹒﹒",
    paypal: "♡﹕꒰ paypal﹒﹒",
    cashapp: "♡﹕꒰ cashapp﹒﹒",
    apple_pay: "♡﹕꒰ apple pay﹒﹒",
    giftcards: "♡﹕꒰ gift cards﹒﹒",
    trade: "♡﹕꒰ trades﹒﹒"
  },

  paymentSelectPlaceholder: "◞ ° payment type . .",
  promptFooter: "-# press `done` when you're ready.",

  prompt: `
{userMention} send your order details using the form for this ticket.
press \`done\` when ready.
`,

  format: `
## order format
-# ticket type: {ticketLabel}
{creatorLine}

{templateText}

-# required keywords: {keywordsText}
`,

  detailsSaved: "custom order details saved, return to the original message to press done.",
  summary: `
## <a:hdns:1514233602374762576>  order review ! <a:hdns:1514233602374762576>

<:ddns:1551307302731251722><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307302731251722>

﹒ ͜ <a:ddns:1543713487715442893> **item**
<:bdns:1552669262458388500> ﹒ ͜  {item}

<:bdns:1552669262458388500> **total**
<:bdns:1552669262458388500> ﹒ ͜  {total}

<:bdns:1552669262458388500> **payment**
<:bdns:1552669262458388500> ﹒ ͜  {payment}

<:bdns:1552669262458388500> **status**
<:bdns:1552669262458388500> ﹒ ͜  review requested 

<:ddns:1551307302731251722><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307282699124806><:ddns:1551307302731251722>

<:bdns:1552669262458388500> ୨୧ all correct ? ♡`,

  reviewPending: `
<:__:1567791778185347162> <:__:1567791778185347162>꒰<:hmphs:1570317847765319690>꒱ order claimed! ⏤ <:bb:1567791873139937322> 
<:__:1567791778185347162>♡⌢﹒thank you for your order
<:__:1567791778185347162>♡⌢﹒details received & being reviewed

<:__:1567791778185347162>♡⌢﹒ {reviewerLabel} ⏤ {creatorsText}
<:__:1567791778185347162> <:hmphs:1569830415017975909><:hmphs:1569830415017975909><:hmphs:1569830415017975909><:hmphs:1569830415017975909><:hmphs:1569830415017975909><:hmphs:1569830415017975909><:hmphs:1569830415017975909><:hmphs:1569830415017975909><:hmphs:1569830415017975909> <:__:1567791778185347162>
`,

  reviewAccepted: `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰<a:ccc:1567806888480083978>  __order accepted__ 
<:aa:1567791793758535731>．please, be, **paitent** and **no rushing** !
`,

  reviewDenied: `
##  order denied ! <:hmphs:1570317847765319690> 

<:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>

﹒ ͜  <:aa:1574316067709517966> your order could not be accepted
<:__:1567791778185347162> ﹒ ͜  review the reason & try again 
<:__:1567791778185347162> ﹒ ͜  **reason:** {reasonText}

<:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>
`,

  reviewDeniedWaiting: "{userMention} please wait for the creator or staff to explain the needed changes.",
  paymentSet: "{userMention} payment has been set.",

  paymentPicker: `
݁　　 　♡ ˖　 ݁݁　　 　 ˖

{paymentMethodsText}

╭ <:hmphs:1570317908138135603> αll pαყmᥱnts αrᥱ fιnαl
꒰ trαnsαctιon fᥱᥱs αrᥱ yoᥙr rᥱsponsιbιlιtყ ꒱
╰ <:hmphs:1570317908138135603> sᥱnd α scrᥱᥱnshot αftᥱr pαყmᥱnt

݁　　 　♡ ˖　 ݁݁　　 　 ˖
`,

  paymentChosen: {
    cashapp: `
<a:ii:1567792001230049421> ﹒﹒**cαѕhαpp**  
݁　　 　♡ ˖　 ݁݁　　 　 ˖

〜 <:aa:1567983559828967535>꒰{paymentDestination} ⸝⸝  
♡﹕꒰**price: __{amount}__**

╭ <:hmphs:1570317908138135603> no refunds; fees covered by buyer
╰ <:hmphs:1570317908138135603> send proof once sent

<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:__:1567791778185347162>
`,
    paypal: `
<a:ii:1567792001230049421> ﹒﹒**paypal**  
݁　　 　♡ ˖　 ݁݁　　 　 ˖

〜 <:aa:1567983559828967535>꒰{paymentDestination} ⸝⸝  
♡﹕꒰**price: __{amount}__**

╭ <:hmphs:1570317908138135603> no refunds; you cover fees
╰ <:hmphs:1570317908138135603> send proof once sent

<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:__:1567791778185347162>
`,
    apple_pay: `
<a:ii:1567792001230049421> ﹒﹒**applepay**
݁　　 　♡ ˖　 ݁݁　　 　 ˖

〜 <:aa:1567983559828967535>꒰{applePayName} ⸝⸝ || **{applePayPhone}** ||
♡﹕꒰**price: __{amount}__**

╭ <:hmphs:1570317908138135603> no refunds; you cover fees
╰ <:hmphs:1570317908138135603> send proof once sent

<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:__:1567791778185347162>
`,
    robux: `
<a:ii:1567792001230049421> ﹒﹒**robux**

〜 <:aa:1567983559828967535>꒰ @ **{robloxPaymentName}**
<:cc:1568662498754826542> {robloxPaymentDestination}
<:cc:1568662498754826542> gamepass (wait for creation)

-#  ♡﹕꒰**price: __{amount}__**

╭ <:hmphs:1570317908138135603> no refunds; you cover fees
╰ <:hmphs:1570317908138135603> send proof once sent

<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:__:1567791778185347162>
`,
    giftcards: `
<a:ii:1567792001230049421> ﹒﹒ **gift card payments**

〜 <:aa:1567983559828967535>꒰ **@ {giftcardName}**
{giftcardList}

♡﹕꒰ **price: __{amount}__**

〜 <:aa:1567983559828967535>꒰ **requirements**
╭ <:hmphs:1570317908138135603> approved, unused cards only
<:hmphs:1570317908138135603> code + receipt required
╰ <:hmphs:1570317908138135603> no refunds or exchanges

-# <:aa:1573011634329362633> send gift card details through your order ticket only.
`,
    trade: `
<a:ii:1567792001230049421> ﹒﹒**trades** 

〜 <:aa:1567983559828967535>꒰ check my trade lf in ${TRADE_CHANNEL_MENTION}
<:cc:1568662498754826542> agree on items + values beforehand
<:cc:1568662498754826542> trades must be **5+ value over**

╭ <:hmphs:1570317908138135603> only send agreed offers
╰ <:hmphs:1570317908138135603> send proof once completed

<:__:1567791778185347162> <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:__:1567791778185347162>
`
  },

  paymentQueueAlert: `
<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰<a:ccc:1567806888480083978>  __queue reminder__
<:aa:1567791793758535731>．**payment confirmed** -﹒
please add buyer to queue!
`,

  paymentConfirmationNeeded: `
## payment confirmation

payment confirmation is needed

• channel: {channelMention}
• payment method: {methodLabel}
• paid amount: {amount}
`,

  paymentConfirmed: `
{userMention}

## order confirmed!

your payment was confirmed and everything is good to go now.
please wait patiently while the rest of your order continues.
`,

  staffOnly: "Only the selected creator or ticket staff can use this.",
  creatorOnly: "Only one of the configured creators can accept this order.",
  ownerOnly: "Only the ticket opener can use this.",
  unknownCreator:
    "I couldn't match that creator yet. Please include a `selected creator:` line using one of the configured creator names.",
  paymentNotReady: "Payment has not been set for this ticket yet.",
  paymentAlreadyChosen: "A payment method was already chosen for this ticket.",
  reviewNotReady: "This order summary is not ready for review yet.",
  reviewClaimRequired: "Claim this ticket with /claim before you accept or deny the order.",
  reviewClaimOwnedByOther:
    "Only the staff member who claimed this ticket can accept or deny the order right now. Claimed by {claimerMention}.",
  reviewReplyBump: "{creatorsText} updated order details are ready to review above.",
  denyReasonRequired: "Please write why the order is being denied first.",
  redoEnabled: "You can send more order details now. Press `done` again when you're ready.",
  paymentPosted: "Payment options were posted in the ticket.",
  paymentPostFailed:
    "I couldn't post the payment options in this ticket. Check my Send Messages, Embed Links, and Use External Emoji permissions, then try again.",
  invalidPaymentMethods: "No valid payment methods were provided for this ticket.",
  donePrompt: "When you are ready, press `done` on the order prompt message.",
  formatCommandReminder: "Send your order details using the form shown in this ticket."
};

const TICKET_ORDER_FLOW_COPY = {
  buttons: EDITABLE_TICKET_ORDER_FLOW_TEXT.buttons,
  paymentSelectPlaceholder: EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentSelectPlaceholder,
  promptFooter: EDITABLE_TICKET_ORDER_FLOW_TEXT.promptFooter,
  prompt: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.prompt, values),
  format: ({ creatorLabel, ...values }) =>
    fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.format, {
      ...values,
      creatorLine: creatorLabel ? `-# selected creator: ${creatorLabel}` : ""
    }),
  detailsSaved: EDITABLE_TICKET_ORDER_FLOW_TEXT.detailsSaved,
  summary: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.summary, values),
  reviewPending: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.reviewPending, values),
  reviewAccepted: (values = {}) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.reviewAccepted, values),
  reviewDenied: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.reviewDenied, values),
  reviewDeniedWaiting: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.reviewDeniedWaiting, values),
  paymentSet: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentSet, values),
  paymentPicker: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentPicker, values),
  paymentChosen: (methodKey, values) =>
    fillTemplate(
      EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentChosen?.[methodKey] ||
        EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentChosen?.cashapp ||
        "",
      values
    ),
  paymentQueueAlert: (values = {}) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentQueueAlert, values),
  paymentConfirmationNeeded: (values) =>
    fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentConfirmationNeeded, values),
  paymentConfirmed: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentConfirmed, values),
  staffOnly: EDITABLE_TICKET_ORDER_FLOW_TEXT.staffOnly,
  creatorOnly: EDITABLE_TICKET_ORDER_FLOW_TEXT.creatorOnly,
  ownerOnly: EDITABLE_TICKET_ORDER_FLOW_TEXT.ownerOnly,
  unknownCreator: EDITABLE_TICKET_ORDER_FLOW_TEXT.unknownCreator,
  paymentNotReady: EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentNotReady,
  paymentAlreadyChosen: EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentAlreadyChosen,
  reviewNotReady: EDITABLE_TICKET_ORDER_FLOW_TEXT.reviewNotReady,
  reviewClaimRequired: EDITABLE_TICKET_ORDER_FLOW_TEXT.reviewClaimRequired,
  reviewClaimOwnedByOther: (claimerMention) =>
    fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.reviewClaimOwnedByOther, { claimerMention }),
  reviewReplyBump: (values) => fillTemplate(EDITABLE_TICKET_ORDER_FLOW_TEXT.reviewReplyBump, values),
  denyReasonRequired: EDITABLE_TICKET_ORDER_FLOW_TEXT.denyReasonRequired,
  redoEnabled: EDITABLE_TICKET_ORDER_FLOW_TEXT.redoEnabled,
  paymentPosted: EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentPosted,
  paymentPostFailed: EDITABLE_TICKET_ORDER_FLOW_TEXT.paymentPostFailed,
  invalidPaymentMethods: EDITABLE_TICKET_ORDER_FLOW_TEXT.invalidPaymentMethods,
  donePrompt: EDITABLE_TICKET_ORDER_FLOW_TEXT.donePrompt,
  formatCommandReminder: EDITABLE_TICKET_ORDER_FLOW_TEXT.formatCommandReminder
};

module.exports = {
  EDITABLE_TICKET_ORDER_FLOW_TEXT,
  TICKET_ORDER_FLOW_COPY
};