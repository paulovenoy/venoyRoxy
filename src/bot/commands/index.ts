import { InteractionContextType } from 'discord.js';
import { dashboardEnv } from '../../env.js';
import { painel, roblox, status, suporte } from './assistant.js';
import type { BotCommand } from '../../types.js';
import { abracar } from './hug.js';
import { beijar } from './kiss.js';
import { anunciar } from './anunciar.js';
import { avatar } from './avatar.js';
import { saldo } from './balance.js';
import { ban } from './ban.js';
import { clearCommand } from './clear.js';
import { cleardm } from './cleardm.js';
import { coinflip } from './coinflip.js';
import { config } from './config.js';
import { daily } from './daily.js';
import { dm } from './dm.js';
import { eightball } from './eightball.js';
import { embedCommand } from './embed.js';
import { falar } from './falar.js';
import { gerargift } from './gerargift.js';
import { gerarkey } from './gerarkey.js';
import { sorteio } from './giveaway.js';
import { helpCommand } from './help.js';
import { kick } from './kick.js';
import { trancar } from './lock.js';
import { pay } from './pay.js';
import { pingCommand } from './ping.js';
import { rank } from './rank.js';
import { top } from './top.js';
import { ship } from './ship.js';
import { enquete } from './enquete.js';
import { resgatargift } from './resgatargift.js';
import { resgatarkey } from './resgatarkey.js';
import { roubar } from './rob.js';
import { serverCommand } from './server.js';
import { lentidao } from './slowmode.js';
import { sugestao } from './sugestao.js';
import { ticket } from './ticket.js';
import { castigo } from './timeout.js';
import { destrancar } from './unlock.js';
import { descastigo } from './untimeout.js';
import { userCommand } from './user.js';
import { trabalhar } from './work.js';
import { templateCommand } from './template.js';
import { call } from './call.js';
import { niveis } from './levels.js';
import { dado, duelo, escolher } from './play.js';

export const commands: BotCommand[] = [
  pingCommand,
  helpCommand,
  serverCommand,
  userCommand,
  embedCommand,
  clearCommand,
  cleardm,
  ticket,
  gerarkey,
  resgatarkey,
  falar,
  eightball,
  avatar,
  sorteio,
  dm,
  config,
  sugestao,
  anunciar,
  ban,
  kick,
  castigo,
  descastigo,
  trancar,
  destrancar,
  lentidao,
  daily,
  saldo,
  pay,
  trabalhar,
  roubar,
  rank,
  top,
  ship,
  enquete,
  coinflip,
  gerargift,
  resgatargift,
  abracar,
  beijar,
  templateCommand,
  ...(dashboardEnv ? [painel] : []),
  roblox,
  status,
  suporte,
  call,
  niveis,
  dado,
  duelo,
  escolher,
];

export function commandRegistration(guildOnly: boolean) {
  return commands.map((command) => {
    const definition = command.data.toJSON();
    delete definition.contexts;
    return guildOnly ? definition : {
      ...definition,
      contexts: command.inDirectMessages
        ? [InteractionContextType.Guild, InteractionContextType.BotDM]
        : [InteractionContextType.Guild],
    };
  });
}
