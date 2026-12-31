import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// Enable the optional dashboard command with local, inert configuration.
Object.assign(process.env, {
  DISCORD_TOKEN: 'offline-test',
  DISCORD_CLIENT_ID: '1',
  DISCORD_CLIENT_SECRET: 'offline-test',
  DISCORD_REDIRECT_URI: 'http://localhost/auth/discord/callback',
  SESSION_SECRET: 'offline-test-secret-for-command-registration',
  DASHBOARD_ENABLED: 'true',
});
const { commandRegistration } = await import('../src/bot/commands/index.ts');
const commands = new Map(commandRegistration(false).map(command => [command.name, command]));
const directory = new URL('./command-contracts/', import.meta.url);
for (const file of readdirSync(directory).filter(file => file.endsWith('.json')).sort()) {
  const expected = JSON.parse(readFileSync(new URL(file, directory), 'utf8'));
  test('/' + expected.name + ' preserves its Discord registration contract', () => {
    const actual = commands.get(expected.name);
    assert.ok(actual, 'command missing from the registry');
    assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected);
  });
}
