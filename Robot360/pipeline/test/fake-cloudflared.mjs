// fake-cloudflared.mjs - stands in for cloudflared in test/outside-share.mjs (no internet, no Cloudflare account): it
// prints the lines a quick tunnel prints (the trycloudflare link, then "Registered tunnel connection") and keeps
// running until it is stopped. FAKE_CF_PIDFILE: where to write its process id, so the test can see it ended.
import { writeFileSync } from 'node:fs';
const url = process.argv[process.argv.indexOf('--url') + 1];
if (process.env.FAKE_CF_PIDFILE) writeFileSync(process.env.FAKE_CF_PIDFILE, String(process.pid));
const say = t => process.stderr.write(`${new Date().toISOString()} INF ${t}\n`);
say('Requesting new quick Tunnel on trycloudflare.com...');
setTimeout(() => {
  say('+--------------------------------------------------------------------------------------------+');
  say('|  Your quick Tunnel has been created! Visit it at (it may take some time to be reachable):  |');
  say('|  https://fake-words-for-tests.trycloudflare.com                                            |');
  say('+--------------------------------------------------------------------------------------------+');
  say(`origin ${url}`);
}, 200);
setTimeout(() => say('Registered tunnel connection connIndex=0 connection=fake event=0 ip=198.41.200.13 location=test protocol=quic'), 500);
setInterval(() => { }, 60000);
