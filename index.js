const { Client, GatewayIntentBits, Partials, REST, Routes, SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, AuditLogEvent } = require('discord.js');

const TOKEN    = process.env.TOKEN;
const LOGS_CHANNEL = process.env.LOGS_CHANNEL || null; // ID salon logs (optionnel)
if (!TOKEN) { console.error("❌ TOKEN manquant"); process.exit(1); }

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildModeration],
  partials: [Partials.Channel],
});

// ── Utilitaire log ──────────────────────────────────────────
async function sendLog(guild, embed) {
  if (!LOGS_CHANNEL) return;
  const ch = guild.channels.cache.get(LOGS_CHANNEL);
  if (ch) ch.send({ embeds: [embed] }).catch(() => {});
}

function modEmbed(color, title, fields, mod) {
  return new EmbedBuilder()
    .setColor(color).setTitle(title)
    .addFields(fields)
    .setFooter({ text: `Par ${mod.tag ?? mod.username}` })
    .setTimestamp();
}

// ── Commandes ───────────────────────────────────────────────
const commands = [
  new SlashCommandBuilder().setName('ban').setDescription('Bannir un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName('membre').setDescription('Membre à bannir').setRequired(true))
    .addStringOption(o => o.setName('raison').setDescription('Raison')),

  new SlashCommandBuilder().setName('unban').setDescription('Débannir un utilisateur')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption(o => o.setName('id').setDescription('ID de l\'utilisateur').setRequired(true))
    .addStringOption(o => o.setName('raison').setDescription('Raison')),

  new SlashCommandBuilder().setName('kick').setDescription('Expulser un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName('membre').setDescription('Membre à expulser').setRequired(true))
    .addStringOption(o => o.setName('raison').setDescription('Raison')),

  new SlashCommandBuilder().setName('mute').setDescription('Mettre en timeout un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('membre').setDescription('Membre').setRequired(true))
    .addIntegerOption(o => o.setName('durée').setDescription('Durée en minutes').setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption(o => o.setName('raison').setDescription('Raison')),

  new SlashCommandBuilder().setName('unmute').setDescription('Retirer le timeout d\'un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('membre').setDescription('Membre').setRequired(true)),

  new SlashCommandBuilder().setName('warn').setDescription('Avertir un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('membre').setDescription('Membre').setRequired(true))
    .addStringOption(o => o.setName('raison').setDescription('Raison').setRequired(true)),

  new SlashCommandBuilder().setName('warnings').setDescription('Voir les avertissements d\'un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('membre').setDescription('Membre').setRequired(true)),

  new SlashCommandBuilder().setName('clearwarns').setDescription('Effacer les avertissements d\'un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('membre').setDescription('Membre').setRequired(true)),

  new SlashCommandBuilder().setName('clear').setDescription('Supprimer des messages')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName('nombre').setDescription('Nombre de messages (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)),

  new SlashCommandBuilder().setName('slowmode').setDescription('Définir le slowmode du salon')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(o => o.setName('secondes').setDescription('Secondes (0 = désactiver)').setRequired(true).setMinValue(0).setMaxValue(21600)),

  new SlashCommandBuilder().setName('lock').setDescription('Verrouiller le salon')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder().setName('unlock').setDescription('Déverrouiller le salon')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder().setName('addrole').setDescription('Donner un rôle à un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption(o => o.setName('membre').setDescription('Membre').setRequired(true))
    .addRoleOption(o => o.setName('rôle').setDescription('Rôle à donner').setRequired(true)),

  new SlashCommandBuilder().setName('removerole').setDescription('Retirer un rôle à un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption(o => o.setName('membre').setDescription('Membre').setRequired(true))
    .addRoleOption(o => o.setName('rôle').setDescription('Rôle à retirer').setRequired(true)),

  new SlashCommandBuilder().setName('userinfo').setDescription('Infos sur un membre')
    .addUserOption(o => o.setName('membre').setDescription('Membre')),

  new SlashCommandBuilder().setName('serverinfo').setDescription('Infos sur le serveur'),
  new SlashCommandBuilder().setName('cmd').setDescription('Liste de toutes les commandes 📋'),
];

// ── Warns en mémoire ────────────────────────────────────────
const warns = new Map(); // userId -> [{raison, date, mod}]

function getWarns(userId) { return warns.get(userId) || []; }
function addWarn(userId, entry) {
  const list = getWarns(userId);
  list.push(entry);
  warns.set(userId, list);
}

// ── Ready ───────────────────────────────────────────────────
client.once('ready', async () => {
  console.log(`✅ ${client.user.tag} connecté`);
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(Routes.applicationCommands(client.user.id), { body: commands.map(c => c.toJSON()) });
  console.log(`✅ Slash commands enregistrées`);
  client.user.setActivity('🔨 Modération', { type: 3 });
});

// ── Interactions ─────────────────────────────────────────────
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const { commandName, options, member, guild, channel, user } = interaction;

  try {
    // BAN
    if (commandName === 'ban') {
      const target = options.getMember('membre');
      const raison = options.getString('raison') || 'Aucune raison';
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      if (!target.bannable) return interaction.reply({ content: '❌ Je ne peux pas bannir ce membre', ephemeral: true });
      await target.ban({ reason: raison });
      const embed = modEmbed(0xe74c3c, '🔨 Membre banni', [
        { name: 'Membre', value: `${target.user.tag}`, inline: true },
        { name: 'Raison', value: raison, inline: true },
      ], user);
      await sendLog(guild, embed);
      return interaction.reply({ embeds: [embed] });
    }

    // UNBAN
    if (commandName === 'unban') {
      const id = options.getString('id');
      const raison = options.getString('raison') || 'Aucune raison';
      await guild.members.unban(id, raison).catch(() => null);
      return interaction.reply({ content: `✅ Utilisateur \`${id}\` débanni.`, ephemeral: true });
    }

    // KICK
    if (commandName === 'kick') {
      const target = options.getMember('membre');
      const raison = options.getString('raison') || 'Aucune raison';
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      if (!target.kickable) return interaction.reply({ content: '❌ Je ne peux pas expulser ce membre', ephemeral: true });
      await target.kick(raison);
      const embed = modEmbed(0xe67e22, '👢 Membre expulsé', [
        { name: 'Membre', value: `${target.user.tag}`, inline: true },
        { name: 'Raison', value: raison, inline: true },
      ], user);
      await sendLog(guild, embed);
      return interaction.reply({ embeds: [embed] });
    }

    // MUTE
    if (commandName === 'mute') {
      const target = options.getMember('membre');
      const duree  = options.getInteger('durée');
      const raison = options.getString('raison') || 'Aucune raison';
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      await target.timeout(duree * 60 * 1000, raison);
      const embed = modEmbed(0xf39c12, '🔇 Membre mute', [
        { name: 'Membre', value: `${target.user.tag}`, inline: true },
        { name: 'Durée', value: `${duree} minute(s)`, inline: true },
        { name: 'Raison', value: raison },
      ], user);
      await sendLog(guild, embed);
      return interaction.reply({ embeds: [embed] });
    }

    // UNMUTE
    if (commandName === 'unmute') {
      const target = options.getMember('membre');
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      await target.timeout(null);
      return interaction.reply({ content: `✅ Timeout retiré pour ${target.user.tag}` });
    }

    // WARN
    if (commandName === 'warn') {
      const target = options.getMember('membre');
      const raison = options.getString('raison');
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      addWarn(target.id, { raison, date: new Date().toLocaleDateString('fr-FR'), mod: user.username });
      const total = getWarns(target.id).length;
      const embed = modEmbed(0xf1c40f, '⚠️ Avertissement', [
        { name: 'Membre', value: `${target.user.tag}`, inline: true },
        { name: 'Total warns', value: `${total}`, inline: true },
        { name: 'Raison', value: raison },
      ], user);
      await sendLog(guild, embed);
      return interaction.reply({ embeds: [embed] });
    }

    // WARNINGS
    if (commandName === 'warnings') {
      const target = options.getMember('membre');
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      const list = getWarns(target.id);
      if (!list.length) return interaction.reply({ content: `✅ ${target.user.tag} n'a aucun avertissement.`, ephemeral: true });
      const embed = new EmbedBuilder()
        .setColor(0xf1c40f).setTitle(`⚠️ Warns de ${target.user.tag}`)
        .setDescription(list.map((w, i) => `**${i+1}.** ${w.raison} — *${w.date} par ${w.mod}*`).join('\n'))
        .setTimestamp();
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // CLEARWARNS
    if (commandName === 'clearwarns') {
      const target = options.getMember('membre');
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      warns.delete(target.id);
      return interaction.reply({ content: `✅ Warns de ${target.user.tag} effacés.`, ephemeral: true });
    }

    // CLEAR
    if (commandName === 'clear') {
      const nb = options.getInteger('nombre');
      await interaction.deferReply({ ephemeral: true });
      const deleted = await channel.bulkDelete(nb, true);
      return interaction.editReply({ content: `🗑️ ${deleted.size} message(s) supprimé(s).` });
    }

    // SLOWMODE
    if (commandName === 'slowmode') {
      const sec = options.getInteger('secondes');
      await channel.setRateLimitPerUser(sec);
      return interaction.reply({ content: sec === 0 ? '✅ Slowmode désactivé.' : `✅ Slowmode défini à **${sec}s**.` });
    }

    // LOCK
    if (commandName === 'lock') {
      await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false });
      return interaction.reply({ content: '🔒 Salon verrouillé.' });
    }

    // UNLOCK
    if (commandName === 'unlock') {
      await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null });
      return interaction.reply({ content: '🔓 Salon déverrouillé.' });
    }

    // ADDROLE
    if (commandName === 'addrole') {
      const target = options.getMember('membre');
      const role   = options.getRole('rôle');
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      await target.roles.add(role);
      return interaction.reply({ content: `✅ Rôle ${role} donné à ${target.user.tag}.` });
    }

    // REMOVEROLE
    if (commandName === 'removerole') {
      const target = options.getMember('membre');
      const role   = options.getRole('rôle');
      if (!target) return interaction.reply({ content: '❌ Membre introuvable', ephemeral: true });
      await target.roles.remove(role);
      return interaction.reply({ content: `✅ Rôle ${role} retiré à ${target.user.tag}.` });
    }

    // USERINFO
    if (commandName === 'userinfo') {
      const target = options.getMember('membre') || member;
      const u = target.user;
      const embed = new EmbedBuilder()
        .setColor(0x3498db).setTitle(`👤 ${u.tag}`)
        .setThumbnail(u.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: 'ID', value: `\`${u.id}\``, inline: true },
          { name: 'Surnom', value: target.nickname || 'Aucun', inline: true },
          { name: 'Compte créé', value: `<t:${Math.floor(u.createdTimestamp/1000)}:D>`, inline: true },
          { name: 'A rejoint', value: `<t:${Math.floor(target.joinedTimestamp/1000)}:D>`, inline: true },
          { name: 'Rôles', value: target.roles.cache.filter(r => r.id !== guild.id).map(r => `${r}`).join(' ') || 'Aucun' },
        ).setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }

    // SERVERINFO
    if (commandName === 'serverinfo') {
      const embed = new EmbedBuilder()
        .setColor(0x9b59b6).setTitle(`🏠 ${guild.name}`)
        .setThumbnail(guild.iconURL())
        .addFields(
          { name: 'ID', value: `\`${guild.id}\``, inline: true },
          { name: 'Membres', value: `${guild.memberCount}`, inline: true },
          { name: 'Propriétaire', value: `<@${guild.ownerId}>`, inline: true },
          { name: 'Créé le', value: `<t:${Math.floor(guild.createdTimestamp/1000)}:D>`, inline: true },
          { name: 'Salons', value: `${guild.channels.cache.size}`, inline: true },
          { name: 'Rôles', value: `${guild.roles.cache.size}`, inline: true },
        ).setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }


    // CMD
    if (commandName === 'cmd') {
      const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('🔨 Commandes — Modération')
        .setDescription('/ban — Bannir un membre\n/unban — Débannir\n/kick — Expulser\n/mute — Mettre en timeout\n/unmute — Retirer le timeout\n/warn — Avertir\n/warnings — Voir les warns\n/clearwarns — Effacer les warns\n/clear — Supprimer des messages\n/slowmode — Définir le slowmode\n/lock — Verrouiller le salon\n/unlock — Déverrouiller\n/addrole — Donner un rôle\n/removerole — Retirer un rôle\n/userinfo — Infos membre\n/serverinfo — Infos serveur')
        .setFooter({ text: 'Toutes les commandes sont en slash (/)' })
        .setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }

  } catch (err) {
    console.error(err);
    if (interaction.replied || interaction.deferred) return;
    interaction.reply({ content: `❌ Erreur : ${err.message}`, ephemeral: true });
  }
});

process.on('unhandledRejection', console.error);
process.on('uncaughtException', console.error);
client.login(TOKEN);
