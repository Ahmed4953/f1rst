/**
 * Test the booking API directly (no browser, no Vite proxy).
 * Run: node server/test-booking.js
 * Make sure the API is running first: npm run dev:api (in a separate terminal, leave it open).
 */
const API = process.env.API_URL || 'http://localhost:3336';

async function main() {
  // Check API is reachable first
  console.log('Checking API at', API, '...');
  try {
    const healthRes = await fetch(API + '/api/health', { signal: AbortSignal.timeout(3000) });
    if (!healthRes.ok) throw new Error('Health check failed');
  } catch (e) {
    console.error('');
    console.error('The API is not running or not reachable on port 3336.');
    console.error('');
    console.error('Do this:');
    console.error('  1. Open a NEW terminal (leave this one open).');
    console.error('  2. Run:  cd', process.cwd());
    console.error('  3. Run:  npm run dev:api');
    console.error('  4. Wait until you see "Booking API listening on 0.0.0.0:3336".');
    console.error('  5. Come back here and run:  npm run test:api');
    console.error('');
    process.exit(1);
  }

  console.log('API is up. Sending test booking...');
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
    const res = await fetch(API + '/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    const text = await res.text();
    console.log('Status:', res.status, res.statusText);
    console.log('Response:', text);
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    if (json && json.error) console.error('Server error message:', json.error);
    if (!res.ok) process.exit(1);
  } catch (err) {
    console.error('Request failed:', err.message);
    console.error('Is the API still running? Run npm run dev:api in another terminal.');
    process.exit(1);
  }
}

main();
