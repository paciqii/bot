function isBenignInteractionResponseError(error) {
  const errorCode = Number(error?.code);
  const errorMessage = String(error?.message || "").toLowerCase();
  return (
    errorCode === 10008 ||
    errorCode === 10003 ||
    errorCode === 10062 ||
    errorCode === 40060 ||
    errorCode === 50027 ||
    errorMessage.includes("unknown message") ||
    errorMessage.includes("unknown channel") ||
    errorMessage.includes("unknown interaction") ||
    errorMessage.includes("already been acknowledged")
  );
}

function withoutInteractionFlags(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const next = { ...payload };
  delete next.flags;
  return next;
}

async function safeInteractionDeferReply(interaction, payload) {
  if (!interaction?.isRepliable?.()) return false;
  if (interaction.deferred || interaction.replied) return true;

  try {
    await interaction.deferReply(payload);
    return true;
  } catch (error) {
    if (isBenignInteractionResponseError(error)) return false;
    throw error;
  }
}

async function safeInteractionReply(interaction, payload) {
  if (!interaction?.isRepliable?.()) return false;

  try {
    if (interaction.deferred) {
      await interaction.editReply(withoutInteractionFlags(payload));
      return true;
    }

    if (interaction.replied) {
      await interaction.followUp(payload);
      return true;
    }

    await interaction.reply(payload);
    return true;
  } catch (error) {
    if (isBenignInteractionResponseError(error)) return false;
    throw error;
  }
}

async function safeInteractionReplyOrChannel(interaction, payload) {
  const replied = await safeInteractionReply(interaction, payload);
  if (replied) return true;

  const channel = interaction?.channel;
  const hasRenderableContent = Boolean(
    payload?.content ||
      (Array.isArray(payload?.embeds) && payload.embeds.length) ||
      (Array.isArray(payload?.components) && payload.components.length)
  );
  if (!channel?.isTextBased?.() || !hasRenderableContent) return false;

  const fallbackPayload = {
    ...withoutInteractionFlags(payload),
    allowedMentions: { parse: [] }
  };
  await channel.send(fallbackPayload).catch(() => null);
  return false;
}

module.exports = {
  isBenignInteractionResponseError,
  safeInteractionDeferReply,
  safeInteractionReply,
  safeInteractionReplyOrChannel
};
