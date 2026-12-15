import { accountRuntime } from './AccountRuntime';

async function main(): Promise<void> {
  const runtime = accountRuntime({ resetInitialOwnerPassword: true });
  try {
    await runtime.ready;
    console.log('Initial owner password updated. Existing owner sessions were revoked.');
  } finally {
    await runtime.close?.();
  }
}

void main().catch(error => {
  console.error('Initial owner password recovery failed:', error instanceof Error ? error.message : 'unknown error');
  process.exitCode = 1;
});
