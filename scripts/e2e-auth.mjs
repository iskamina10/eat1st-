// Browser test of the auth journey against the in-memory Supabase mock (build with EAT1ST_MOCK=1).
//   EAT1ST_MOCK=1 node scripts/offline-build.mjs && node scripts/e2e-auth.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const require = createRequire(process.env.FL_TOOLS ? process.env.FL_TOOLS + '/node_modules/' : '/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist-mock');
const PORT = 4174, BASE = `http://localhost:${PORT}/`;
const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: dir, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

let failed = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, geolocation: { latitude: 49.8047, longitude: 73.1094 }, permissions: ['geolocation', 'notifications'] });
await ctx.addInitScript(() => {
  window.__notes = [];
  Object.defineProperty(navigator, 'serviceWorker', { value: undefined });
  window.Notification = class { static permission = 'granted'; static requestPermission = async () => 'granted'; constructor(t, o) { window.__notes.push({ t, ...o }); } };
});
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const text = async () => (await page.locator('body').innerText());
const go = async (hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForTimeout(350); };
const signOut = async () => { await page.click('[data-testid=logout]'); await page.click('button:has-text("Выйти"):visible >> nth=-1'); await page.waitForTimeout(400); };

// ---- landing
await page.goto(BASE); await page.waitForTimeout(500);
let t = await text();
ok(t.includes("One person's surplus can be another person's hope") && !/Хорошая еда|илот/.test(t), 'landing shows the quote, no old headline, no pilot wording');
ok(!/демо|Демо|вымышлен/.test(t), 'landing has no demo wording');
ok(!/кг еды спасено|успешных передач/.test(t), 'landing has no impact numbers');

// ---- login page: no demo accounts / simulated notice
await go('/login'); t = await text();
ok(!/demo123|Демо-аккаунты|Имитация/.test(t), 'login has no demo accounts or simulation notice');
ok(t.includes('Продолжить с Google') && t.includes('Продолжить с Apple'), 'login offers Google and Apple');

// ---- wrong credentials
await page.fill('input[type=email]', 'nobody@example.kz'); await page.fill('input[type=password]', 'WrongPass123');
await page.click('[data-testid=login-submit]'); await page.waitForTimeout(300);
ok((await text()).includes('Неверный e-mail или пароль'), 'wrong credentials rejected');

// ---- register a volunteer (e-mail confirmation required)
await go('/register'); await page.click('[data-testid=role-volunteer]');
await page.fill('form input:not([type])', 'Айдана Тест');
await page.selectOption('form select', 'center');
await page.fill('input[type=tel]', '+7 701 123 45 67');
await page.click('button:has-text("Пн")'); await page.click('button:has-text("Утро")');
await page.fill('input[type=email]', 'aidana@example.kz');
await page.fill('input[type=password]', 'short');
await page.click('[data-testid=reg-submit]'); await page.waitForTimeout(300);
ok((await text()).includes('Минимум 8 символов'), 'short password rejected by the form');
await page.fill('input[type=password]', 'GoodPass123');
await page.click('[data-testid=reg-submit]'); await page.waitForTimeout(500);
ok(await page.locator('[data-testid=confirm-sent]').isVisible(), 'confirmation e-mail screen shown');
await page.click('[data-testid=reg-enter]'); await page.waitForTimeout(300);
await page.fill('input[type=email]', 'aidana@example.kz'); await page.fill('input[type=password]', 'GoodPass123');
await page.click('[data-testid=login-submit]'); await page.waitForTimeout(400);
ok((await text()).includes('Подтвердите e-mail'), 'unconfirmed e-mail cannot sign in');
await page.evaluate(() => window.__mockConfirmEmail('aidana@example.kz'));
await page.click('[data-testid=login-submit]'); await page.waitForTimeout(900);
t = await text();
ok(t.includes('Айдана Тест') && (await page.locator('[data-testid=logout]').count()) > 0, 'confirmed user signs in and lands in the volunteer dashboard');
ok(/На проверке/.test(t), 'new account is pending verification');

// ---- session survives reload
await page.reload(); await page.waitForTimeout(700);
ok((await text()).includes('Айдана Тест'), 'session persists after reload');

// ---- volunteer must not reach admin
await go('/admin'); await page.waitForTimeout(300);
ok(!(await text()).includes('Пользователи, донации'), 'volunteer cannot open the admin area');

// ---- logout
await signOut();
ok((await page.locator('input[type=email]').count()) > 0 || (await text()).includes('Войти'), 'logout returns to public pages');

// ---- Google sign-in → onboarding as receiver
await go('/login'); await page.click('[data-testid=oauth-google]'); await page.waitForTimeout(700);
t = await text();
ok(t.includes('Завершите регистрацию'), 'Google user without role is sent to onboarding');
await page.click('[data-testid=role-receiver]');
await page.fill('form input:not([type])', 'Детский дом Тест');
const selects = page.locator('form select'); await selects.nth(0).selectOption('shelter'); await selects.nth(2).selectOption('oktyabr').catch(() => {});
await page.fill('input[type=tel]', '+7 702 555 44 33');
await page.click('button:has-text("Холодильник")');
const addr = page.locator('form input:not([type])'); await addr.nth(1).fill('ул. Тестовая 1');
await page.click('[data-testid=reg-submit]'); await page.waitForTimeout(300);
if ((await text()).includes('Проверьте поля')) { // district select index differs per form: pick by option
  await page.locator('form select').evaluateAll((els) => els.forEach((el) => { if ([...el.options].some((o) => o.value === 'oktyabr')) { el.value = 'oktyabr'; el.dispatchEvent(new Event('change', { bubbles: true })); } }));
  await page.click('[data-testid=reg-submit]'); await page.waitForTimeout(300);
}
await page.waitForTimeout(700);
ok((await text()).includes('Детский дом Тест'), 'onboarding saved and opened the receiver dashboard');
await signOut();

// ---- Apple not enabled → honest error
await go('/login'); await page.click('[data-testid=oauth-apple]'); await page.waitForTimeout(300);
ok((await text()).includes('пока не включён'), 'disabled provider shows an honest message');

// ---- admin verifies the volunteer
await page.fill('input[type=email]', 'admin@mock.test'); await page.fill('input[type=password]', 'AdminPass123');
await page.click('[data-testid=login-submit]'); await page.waitForTimeout(900);
await go('/admin/users'); await page.waitForTimeout(500);
t = await text();
ok(t.includes('Айдана Тест') && t.includes('Детский дом Тест'), 'admin sees real registered users');
const rows = await page.locator('[data-testid=user-row]').count();
ok(rows === 2, `admin list has exactly the 2 registered users (got ${rows})`);
await page.locator('[data-testid^=approve-]').first().click(); await page.waitForTimeout(250);
await page.click('button:has-text("Подтвердить"):visible >> nth=-1'); await page.waitForTimeout(700);
ok((await page.locator('[data-testid^=approve-]').count()) === 1, 'approval removed one pending row');
await page.locator('[data-testid^=approve-]').first().click(); await page.waitForTimeout(250);
await page.click('button:has-text("Подтвердить"):visible >> nth=-1'); await page.waitForTimeout(700);
await signOut();

// ---- verified volunteer: proximity alerts near the verified organisation
await go('/login');
await page.fill('input[type=email]', 'aidana@example.kz'); await page.fill('input[type=password]', 'GoodPass123');
await page.click('[data-testid=login-submit]'); await page.waitForTimeout(900);
await go('/volunteer/nearby'); await page.waitForTimeout(600);
t = await text();
ok(t.includes('Детский дом Тест'), 'verified volunteer sees the verified organisation');
ok((await page.locator('[data-testid=tilemap]').count()) === 1, 'real map component is rendered');
ok((await page.locator('[data-testid=marker-point]').count()) >= 1, 'collection points appear on the map');
// place the volunteer ~300 m from the organisation (district Oktyabr, jitter up to ~0.7 km), radius 2 km
await ctx.setGeolocation({ latitude: 49.8047 + (35 - 28) * 0.22 / 111, longitude: 73.1094 + (62 - 50) * 0.22 / (111.32 * Math.cos(49.8047 * Math.PI / 180)) });
await page.click('button:has-text("2 км")');
await page.click('[data-testid=prox-on]'); await page.waitForTimeout(1800);
const notes = await page.evaluate(() => window.__notes);
ok(notes.length >= 1 && /Детский дом Тест/.test(notes[0].body || ''), 'system notification fired when the volunteer is near the organisation: ' + JSON.stringify(notes[0] || null));
await go('/volunteer/notifications'); await page.waitForTimeout(400);
ok((await text()).includes('Вы рядом с организацией'), 'in-app notification recorded');
await signOut();

// ---- donor sees collection points on the map
await page.evaluate(() => { window.__mockAutoConfirm = true; });
await go('/register'); await page.click('[data-testid=role-donor]');
const inputs = page.locator('form input:not([type])');
await inputs.nth(0).fill('Пекарня Тест');
await page.locator('form select').nth(0).selectOption('bakery');
await inputs.nth(1).fill('ул. Бухар-Жырау 1');
await page.locator('form select').nth(1).selectOption('center');
await page.fill('input[type=tel]', '+7 703 111 22 33');
await page.fill('input[type=email]', 'bakery@example.kz'); await page.fill('input[type=password]', 'GoodPass123');
await page.click('[data-testid=reg-submit]'); await page.waitForTimeout(1200);
await go('/donor/points'); await page.waitForTimeout(600);
const cards = await page.locator('[data-testid=donor-point-card]').count();
ok(cards === 4, `donor sees the 4 collection points (got ${cards})`);
ok((await page.locator('[data-testid=marker-point]').count()) === 4, 'donor map shows 4 point markers');
await page.screenshot({ path: '/tmp/e2e/shots/donor-points.png' });
await signOut();

// ---- password recovery link
await page.evaluate(() => window.__mockRecovery()); await page.waitForTimeout(500);
ok((await text()).includes('Новый пароль'), 'recovery link opens the new-password screen');
await page.fill('input[type=password]', 'BrandNewPass1'); await page.click('button:has-text("Сохранить пароль")'); await page.waitForTimeout(600);
ok(!(await text()).includes('Сохранить пароль'), 'new password saved');

ok(errors.length === 0, 'no page errors ' + JSON.stringify(errors));
await page.screenshot({ path: '/tmp/e2e/shots/auth-final.png' });
await browser.close(); srv.kill();
console.log(failed ? `\n${failed} FAILED` : '\nALL AUTH E2E CHECKS PASSED');
process.exit(failed ? 1 : 0);
