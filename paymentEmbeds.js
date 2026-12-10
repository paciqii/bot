const { EmbedBuilder } = require("discord.js");
const {
  EMBED_COPY,
  PAYMENT_AGREEMENT_TEXT,
  PAYMENT_ORDER_WAIT_TEXT,
  PAYMENT_METHOD_CONFIG,
  buildPaymentReceiptText,
  PAYMENT_CONFIRM_TEXT
} = require("./editableContent");

const THEME_COLOR = 0xffedfa;

function buildPaymentAgreementEmbed() {
  return new EmbedBuilder().setColor(THEME_COLOR).setDescription(PAYMENT_AGREEMENT_TEXT);
}

function buildPaymentMethodEmbed(methodKey) {
  const method = PAYMENT_METHOD_CONFIG[methodKey];
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(method.instructions)
    .setFooter({ text: EMBED_COPY.shared.footers.paymentMini });
}

function buildReceiptEmbed(selectedPaymentMethod, orderDetails, total) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(buildPaymentReceiptText(selectedPaymentMethod, orderDetails, total));
}

function buildConfirmOrderEmbed() {
  return new EmbedBuilder().setColor(THEME_COLOR).setDescription(PAYMENT_CONFIRM_TEXT);
}

module.exports = {
  PAYMENT_METHOD_CONFIG,
  PAYMENT_ORDER_WAIT_TEXT,
  buildPaymentAgreementEmbed,
  buildPaymentMethodEmbed,
  buildReceiptEmbed,
  buildConfirmOrderEmbed
};
