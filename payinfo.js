const {
  SlashCommandBuilder,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");
const {
  PAYMENT_METHOD_CONFIG,
  buildPaymentAgreementEmbed
} = require("../constants/paymentEmbeds");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { SERVER_CONFIG } = require("../config/server");

const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const SELLER_ROLE_ID = SERVER_CONFIG.roles.seller;
const PANEL_ACCESS_ROLE_IDS = SERVER_CONFIG.roles.panelAccess;
const PAYMENT_BUTTON_METHOD_KEYS = ["paypal", "cashapp", "robux", "apple_pay"];

function resolveConfiguredComponentEmoji(rawEmoji) {
  const emojiValue = String(rawEmoji || "").trim();
  if (!emojiValue) return null;

  const customEmojiMatch = emojiValue.match(/^<(a?):([A-Za-z0-9_~]+):(\d+)>$/);
  if (customEmojiMatch) {
    const [, animatedFlag, name, id] = customEmojiMatch;
    return {
      id,
      name,
      animated: animatedFlag === "a"
    };
  }

  return emojiValue;
}

function buildPaymentButton(methodKey) {
  const method = PAYMENT_METHOD_CONFIG[methodKey];
  const buttonConfig = PLAIN_TEXT_COPY.commands.payInfo.buttons?.[methodKey] || {};
  const button = new ButtonBuilder()
    .setCustomId(`paymethod:${methodKey}`)
    .setLabel(String(buttonConfig.label || method?.label || methodKey).trim().slice(0, 80))
    .setStyle(ButtonStyle.Secondary);

  const emoji = resolveConfiguredComponentEmoji(buttonConfig.emoji);
  if (emoji) {
    button.setEmoji(emoji);
  }

  return button;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.payInfo.name)
    .setDescription(COMMAND_META.payInfo.description)
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.payInfo.options.ticketChannelId.name)
        .setDescription(COMMAND_META.payInfo.options.ticketChannelId.description)
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    ),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const member = interaction.member ?? (await interaction.guild.members.fetch(interaction.user.id));
    if (!PANEL_ACCESS_ROLE_IDS.some((roleId) => member?.roles?.cache?.has(roleId))) {
      await interaction.editReply({
        content: PLAIN_TEXT_COPY.commands.payInfo.noPermission,
      });
      return;
    }

    const targetChannel = interaction.options.getChannel("ticketchannelid", true);

    const actionRow = new ActionRowBuilder().addComponents(
      ...PAYMENT_BUTTON_METHOD_KEYS.map((methodKey) => buildPaymentButton(methodKey))
    );

    const sent = await targetChannel
      .send({
        embeds: [buildPaymentAgreementEmbed()],
        components: [actionRow]
      })
      .catch((error) => {
        console.warn("[PayInfo] Failed to send payment agreement:", error?.rawError || error?.message || error);
        return null;
      });

    if (!sent) {
      await interaction.editReply({
        content: PLAIN_TEXT_COPY.commands.payInfo.sendFailed(targetChannel)
      });
      return;
    }

    if (typeof interaction.client.registerInteractiveMessage === "function") {
      interaction.client.registerInteractiveMessage(sent);
    }

    await interaction.editReply({
      content: PLAIN_TEXT_COPY.commands.payInfo.sent(targetChannel)
    });
  }
};
