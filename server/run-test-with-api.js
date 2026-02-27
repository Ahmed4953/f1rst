/**
 * Wait for the API to be running, then run the booking test.
 * Does NOT start the API (on Windows the test can't reach a child server).
 *
 * Use two terminals:
 *   Terminal 1: npm run dev:api   (leave running)
 *   Terminal 2: npm run test:api:full
 *
 * Or run test:api:full first — it will wait up to 30s for you to start the API in another terminal.
 */
import http from 'node:http';

const PORT = 3336;
const HOSTS_TO_TRY = ['127.0.0.1', 'localhost'];

function httpGet(path, host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: host,
        port: PORT,
        path,
        method: 'GET',
        timeout: 3000,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('timeout'));
    });
    req.end();
  });
}

function httpPost(path, body, host = '127.0.0.1') {
  const bodyStr = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: host,
        port: PORT,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr),
        },
        timeout: 8000,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('timeout'));
    });
    req.write(bodyStr);
    req.end();
  });
}

async function main() {
  console.log('Waiting for API on port 3336 (up to 30s)...');
  console.log('Start the API first in another terminal: npm run dev:api\n');

  let ready = false;
  let workingHost = null;
  for (let i = 0; i < 30; i++) {
    for (const host of HOSTS_TO_TRY) {
      try {
        const res = await httpGet('/api/health', host);
        if (res.statusCode === 200) {
          ready = true;
          workingHost = host;
          break;
        }
      } catch (_) {}
    }
    if (ready) break;
    await new Promise((r) => setTimeout(r, 1000));
  }

  if (!ready) {
    console.error('API did not respond after 30s.');
    console.error('');
    console.error('Check: With the API running (npm run dev:api), open in your browser:');
    console.error('  http://localhost:3336/api/health');
    console.error('You should see {"ok":true}. If not, the API is not reachable (firewall/port).');
    console.error('');
    console.error('Then: Terminal 1 = npm run dev:api (keep running), Terminal 2 = npm run test:api:full');
    process.exit(1);
  }
  console.log('API reached at', workingHost + ':' + PORT);

  console.log('API is ready. Sending test booking...\n');

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const start = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}T14:00:00`;
  const body = {
    serviceId: 'exterior',
    start,
    name: 'Test User',
    phone: '+49 123 456789',
    email: 'test@example.com',
  };

  try {
    const res = await httpPost('/api/bookings', body, workingHost);
    console.log('Status:', res.statusCode, res.statusCode === 201 ? 'Created' : 'Error');
    console.log('Response:', res.body);
    let json;
    try {
      json = JSON.parse(res.body);
    } catch {
      json = null;
    }
    if (json && json.error) console.error('Server error message:', json.error);
    process.exit(res.statusCode >= 200 && res.statusCode < 300 ? 0 : 1);
  } catch (err) {
    console.error('Request failed:', err.message);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
