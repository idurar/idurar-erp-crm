import assert from 'node:assert/strict';
import test from 'node:test';
import { runScript } from './helpers/cli.mjs';

// Nothing listens on port 1, so every script waits out the 10 s server selection timeout.
const unreachable = 'mongodb://owner:s3cret-pass@127.0.0.1:1/idurar';

test('setup and reset explain an unreachable MongoDB and never print the password', async () => {
  const [setup, reset] = await Promise.all([
    runScript('setup.ts', { DATABASE: unreachable }),
    runScript('reset.ts', { DATABASE: unreachable }),
  ]);

  assert.equal(setup.code, 1);
  assert.match(setup.stderr, /Setup failed: Connection refused\. Make sure MongoDB is running/);

  assert.equal(reset.code, 1);
  assert.match(reset.stderr, /Reset failed: cannot connect to MongoDB/);
  assert.match(reset.stderr, /DATABASE = mongodb:\/\/owner:\*\*\*\*@127\.0\.0\.1:1\/idurar/);

  for (const output of [setup.stdout, setup.stderr, reset.stdout, reset.stderr]) {
    assert.ok(!output.includes('s3cret-pass'), 'password leaked');
  }
});
