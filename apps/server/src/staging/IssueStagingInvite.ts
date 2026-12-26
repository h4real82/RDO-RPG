import { INVITE_PATH, issueStagingToken, STAGING_ORIGIN, stagingKey } from './StagingTokens';

try {
  if (process.argv.length !== 2 || process.env.PUBLIC_ORIGIN !== STAGING_ORIGIN) {
    throw new Error('Run without arguments in the staging server environment.');
  }
  const key = stagingKey(process.env.RDO_STAGING_INVITE_KEY, 'RDO_STAGING_INVITE_KEY');
  const url = new URL(INVITE_PATH, STAGING_ORIGIN);
  url.hash = `token=${issueStagingToken('invite', key)}`;
  process.stdout.write(`${url.href}\n`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Staging invite issuance failed.');
  process.exitCode = 1;
}
