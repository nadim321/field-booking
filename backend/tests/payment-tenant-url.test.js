const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

/** Load attempt.service with mocked I/O and capture the gateway parameters. */
function fixture() {
  let captured = null;
  const connection = {
    async query(sql) {
      if (sql.startsWith('INSERT INTO payment_transactions')) return [[{ insertId: 7 }]];
      return [[]];
    },
  };
  const booking = {
    id: 3, price: 2000, amount_paid: 0, payment_status: 'pending', status: 'confirmed',
    customer_name: 'Test', customer_phone: '01700000000', customer_email: 'test@example.com',
  };
  const sandbox = {
    module: { exports: {} },
    require(name) {
      if (name.endsWith('cancellation.service')) {
        return { transaction: async fn => fn(connection), getBooking: async () => booking };
      }
      if (name.endsWith('db-async')) {
        return { dbGetAsync: async () => ({ id: 7, tran_id: 't', amount: 500, status: 'initiated' }), dbRunAsync: async () => {} };
      }
      if (name.endsWith('payment.service')) {
        return { computeRequiredAdvance: async () => 500, confirmPaymentByValId: async () => ({ ok: true }) };
      }
      if (name.endsWith('sslcommerz.provider')) {
        return {
          generateTranId: () => 'tran-3',
          initiateSession: async params => {
            captured = params;
            return { status: 'SUCCESS', GatewayPageURL: 'https://gateway.test/session', sessionkey: 'sk' };
          },
          isGatewayUrl: () => true,
        };
      }
      if (name.endsWith('config/env')) return { paymentPublicBaseUrl: 'https://booking.dreamscraftbd.com' };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '../services/payments/attempt.service.js'), 'utf8'),
    sandbox
  );
  return { service: sandbox.module.exports, captured: () => captured };
}

test('gateway return URLs use the caller-supplied tenant host', async () => {
  const f = fixture();
  await f.service.initiate(3, undefined, 'https://dhaka.booking.dreamscraftbd.com');
  for (const name of ['success', 'fail', 'cancel', 'ipn']) {
    assert.equal(f.captured()[`${name}_url`], `https://dhaka.booking.dreamscraftbd.com/api/payments/${name}`);
  }
});

test('single-tenant callers keep the configured global base URL', async () => {
  const f = fixture();
  await f.service.initiate(3, undefined);
  assert.equal(f.captured().success_url, 'https://booking.dreamscraftbd.com/api/payments/success');
});

test('a malformed base URL is rejected before contacting the gateway', async () => {
  const f = fixture();
  await assert.rejects(() => f.service.initiate(3, undefined, 'not a url'), /valid payment base URL/);
  assert.equal(f.captured(), null);
});
