const axios = require("axios");
const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const ROBLOX_USERS_API = "https://users.roblox.com/v1/users";
const ROBLOX_THUMBNAILS_API = "https://thumbnails.roblox.com/v1/users/avatar";
const ROBLOX_USERNAME_LOOKUP_API = "https://users.roblox.com/v1/usernames/users";

async function fetchRobloxUser(userId) {
  const url = `${ROBLOX_USERS_API}/${userId}`;
  const response = await axios.get(url, {
    timeout: 10000,
    validateStatus: () => true
  });

  if (response.status === 404 || response.data?.errors) {
    return null;
  }

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Roblox user API failed with status ${response.status}`);
  }

  return response.data;
}

async function fetchAvatarThumbnail(userId) {
  const response = await axios.get(ROBLOX_THUMBNAILS_API, {
    params: {
      userIds: userId,
      size: "720x720",
      format: "Png",
      isCircular: false
    },
    timeout: 10000,
    validateStatus: () => true
  });

  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Roblox thumbnail API failed with status ${response.status}`
    );
  }

  const imageUrl = response.data?.data?.[0]?.imageUrl ?? null;
  return imageUrl;
}

async function fetchUserIdFromUsername(username) {
  const response = await axios.post(
    ROBLOX_USERNAME_LOOKUP_API,
    {
      usernames: [username],
      excludeBannedUsers: false
    },
    {
      timeout: 10000,
      validateStatus: () => true
    }
  );

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Roblox username lookup API failed with status ${response.status}`);
  }

  return response.data?.data?.[0]?.id ? String(response.data.data[0].id) : null;
}

function formatCreationDate(isoDate) {
  if (!isoDate) return "Unknown";

  return new Date(isoDate).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

function buildErrorEmbed(message) {
  const errorCopy = EMBED_COPY.commands.avatar.error(message);
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setTitle(errorCopy.title)
    .setDescription(errorCopy.description)
    .setFooter({ text: errorCopy.footer })
    .setTimestamp();
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.avatar.name)
    .setDescription(COMMAND_META.avatar.description)
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.avatar.options.userId.name)
        .setDescription(COMMAND_META.avatar.options.userId.description)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.avatar.options.username.name)
        .setDescription(COMMAND_META.avatar.options.username.description)
        .setRequired(false)
    ),

  async execute(interaction) {
    const userIdRaw = interaction.options.getString("userid");
    const usernameRaw = interaction.options.getString("username");
    const userIdInput = userIdRaw?.trim();
    const usernameInput = usernameRaw?.trim();

    if (!userIdInput && !usernameInput) {
      const invalidEmbed = buildErrorEmbed(
        "Provide either a numeric user ID or a username."
      );
      await interaction.reply({ embeds: [invalidEmbed], ephemeral: true });
      return;
    }

    if (userIdInput && !/^\d+$/.test(userIdInput)) {
      const invalidEmbed = buildErrorEmbed(
        "Invalid user ID. Please provide a numeric Roblox user ID."
      );
      await interaction.reply({ embeds: [invalidEmbed], ephemeral: true });
      return;
    }

    await interaction.deferReply();

    try {
      let resolvedUserId = userIdInput;
      if (!resolvedUserId && usernameInput) {
        resolvedUserId = await fetchUserIdFromUsername(usernameInput);
      }

      if (!resolvedUserId) {
        const notFoundByUsername = buildErrorEmbed(
          "No Roblox user found for that username. Please check and try again."
        );
        await interaction.editReply({ embeds: [notFoundByUsername] });
        return;
      }

      const userData = await fetchRobloxUser(resolvedUserId);

      if (!userData) {
        const notFoundEmbed = buildErrorEmbed(
          "No Roblox user found for that ID. Please check and try again."
        );
        await interaction.editReply({ embeds: [notFoundEmbed] });
        return;
      }

      const avatarUrl = await fetchAvatarThumbnail(resolvedUserId);
      const username = userData.name ?? "Unknown";
      const displayName = userData.displayName ?? username;
      const createdAt = formatCreationDate(userData.created);

      const embed = new EmbedBuilder()
        .setColor(0xffedfa)
        .setTitle(EMBED_COPY.commands.avatar.title({ username, displayName }))
        .addFields(
          { name: EMBED_COPY.commands.avatar.fields.userId, value: resolvedUserId, inline: true },
          { name: EMBED_COPY.commands.avatar.fields.created, value: createdAt, inline: true }
        )
        .setFooter({ text: EMBED_COPY.commands.avatar.footer })
        .setTimestamp();

      if (avatarUrl) {
        embed.setImage(avatarUrl).setThumbnail(avatarUrl);
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("Avatar command error:", error);
      const apiErrorEmbed = buildErrorEmbed(
        "Something went wrong while contacting Roblox APIs. Please try again."
      );
      await interaction.editReply({ embeds: [apiErrorEmbed] });
    }
  }
};
