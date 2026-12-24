// Shows a face to the Face ID of a simulator, as Features > Face ID of the Simulator app does, for
// the flow e2e/maestro/ios/lock.yaml. Maestro has no command for it, and a flow can only make HTTP
// requests, so this listens on the machine itself, prints its address and takes a POST whose body
// is `match` or `nomatch`. scripts/e2e-ios.sh starts and stops it.
//
//   node scripts/simulator-face.ts <simulator>
import { execFile } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { promisify } from 'node:util';

const FACES = ['match', 'nomatch'];

const simulator = process.argv[2];
if (simulator === undefined) {
  console.error('Usage: node scripts/simulator-face.ts <simulator>');
  process.exit(2);
}

async function show(face: string): Promise<void> {
  const name = `com.apple.BiometricKit_Sim.pearl.${face}`;
  await promisify(execFile)('xcrun', ['simctl', 'spawn', simulator!, 'notifyutil', '-p', name]);
}

const server = http.createServer((request, response) => {
  void (async () => {
    const face = await text(request);
    if (request.method !== 'POST' || !FACES.includes(face)) {
      response.writeHead(400).end();
      return;
    }
    await show(face);
    response.writeHead(204).end();
  })().catch((error: unknown) => {
    console.error(error);
    response.writeHead(500).end();
  });
});

server.listen(0, '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
});
