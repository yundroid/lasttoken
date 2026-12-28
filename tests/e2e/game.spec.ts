import { devices, expect, test, type Page } from '@playwright/test';

interface GameHandle {
  screen: string;
  sim: {
    x: number;
    vx: number;
    z: number;
    crashed: boolean;
    score: number;
    networkActive: boolean;
    step(steer: number): void;
    habits: { right: number; samples: number };
  };
}
declare global {
  interface Window {
    __game: GameHandle;
  }
}

const RAD = Math.PI / 180;

/** Fake sensor: landscape phone (top edge left) leaned back 35° and turned by `wheel`. */
async function tilt(page: Page, wheel: number): Promise<void> {
  const lean = 35 * RAD;
  const up = { x: Math.cos(wheel * RAD) * Math.cos(lean), y: Math.sin(wheel * RAD) * Math.cos(lean), z: Math.sin(lean) };
  await page.evaluate(({ beta, gamma }) => {
    window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma }));
  }, { beta: Math.asin(up.y) / RAD, gamma: Math.atan2(-up.x, up.z) / RAD });
}

const screenIs = (page: Page, name: string, timeout = 5000) =>
  expect.poll(() => page.evaluate(() => window.__game.screen), { timeout }).toBe(name);
const playerX = (page: Page) => page.evaluate(() => window.__game.sim.x);

/** Drives sideways through the field until something is hit. */
async function crash(page: Page): Promise<void> {
  await page.waitForFunction(() => ['crash', 'result'].includes(window.__game.screen), null, { timeout: 45_000 });
}

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
});
test.afterEach(() => expect(errors).toEqual([]));

test('desktop: start, steer with keys, crash, instant restart, record survives reload', async ({ page }) => {
  await page.goto('/?debug=1&seed=7');
  await expect(page.getByRole('heading', { name: 'Last Token' })).toBeVisible();
  await page.getByRole('button', { name: 'Başla' }).click();
  await screenIs(page, 'run');
  await expect(page.locator('.speed')).toHaveText(/^\d+ token\/sn$/);
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => playerX(page)).toBeGreaterThan(1);
  await page.keyboard.up('ArrowRight');
  await crash(page);
  await screenIs(page, 'result');
  await expect(page.locator('.result')).toBeVisible();

  const ms = await page.evaluate(async () => {
    const from = performance.now();
    document.querySelector<HTMLButtonElement>('.result .primary')!.click();
    while (window.__game.screen !== 'run' || window.__game.sim.z <= 0 || window.__game.sim.crashed) {
      await new Promise((r) => requestAnimationFrame(r));
    }
    return performance.now() - from;
  });
  expect(ms).toBeLessThan(500);

  await page.reload();
  await expect(page.locator('.menu .best')).toContainText('Rekor');
});

test('the network shows its prediction after the warm-up and remembers the player', async ({ page }) => {
  await page.goto('/?debug=1&seed=7');
  await page.getByRole('button', { name: 'Başla' }).click();
  await screenIs(page, 'run');
  await expect(page.locator('.prediction')).toHaveText('');
  await page.evaluate(() => {
    const { sim } = window.__game;
    while (!sim.networkActive) {
      sim.step(0);
      sim.crashed = false;
    }
    sim.habits.right = 0.95;
    sim.habits.samples = 20;
  });
  await expect(page.locator('.prediction')).toHaveText(/tahmin %\d+/);
  await crash(page);
  await expect(page.locator('.analysis')).toHaveText(/Ağ .+\./);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('last-token')!).habits.right);
  expect(saved).toBeGreaterThan(0.5);
});

test('pause, resume with countdown, and background handling', async ({ page }) => {
  await page.goto('/?debug=1&seed=7');
  await page.getByRole('button', { name: 'Başla' }).click();
  await page.getByRole('button', { name: 'Duraklat' }).click();
  await screenIs(page, 'paused');
  const z = await page.evaluate(() => window.__game.sim.z);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__game.sim.z)).toBe(z);
  await page.getByRole('button', { name: 'Devam et' }).click();
  await screenIs(page, 'countdown');
  await expect(page.locator('.count')).toHaveText('3');
  await screenIs(page, 'run');

  const setHidden = (hidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await setHidden(true);
  await screenIs(page, 'paused');
  await setHidden(false);
  await screenIs(page, 'countdown');
  await screenIs(page, 'run');
});

test('returning after a long time in the background still counts down from 3', async ({ page }) => {
  // A real background stops animation frames, so the next frame arrives with a huge time gap.
  await page.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window);
    let frozen = false;
    let waiting: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (cb) => (frozen ? waiting.push(cb) : real((t) => (frozen ? waiting.push(cb) : cb(t))));
    Object.assign(window, {
      __background(hidden: boolean, withEvent: boolean) {
        frozen = hidden;
        if (withEvent) {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
          document.dispatchEvent(new Event('visibilitychange'));
        }
        if (hidden) return;
        for (const cb of waiting) real(cb);
        waiting = [];
      },
    });
  });
  const background = (hidden: boolean, withEvent: boolean) =>
    page.evaluate(([h, e]) => (window as unknown as { __background(h: boolean, e: boolean): void }).__background(h!, e!), [hidden, withEvent]);
  const z = () => page.evaluate(() => window.__game.sim.z);

  await page.goto('/?debug=1&seed=7');
  await page.getByRole('button', { name: 'Başla' }).click();
  await screenIs(page, 'run');
  // Second round: some web views freeze without announcing it.
  for (const withEvent of [true, false]) {
    await background(true, withEvent);
    const left = await z();
    await page.waitForTimeout(3500);
    await background(false, withEvent);
    await expect(page.locator('.count')).toHaveText('3', { timeout: 1000 });
    expect(await z() - left).toBeLessThan(1);
    await screenIs(page, 'run');
  }
});

test.describe('phone', () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7 landscape']!;
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test('tilting steers relative to the grip at the start', async ({ page }) => {
    await page.goto('/?debug=1&seed=7');
    await tilt(page, 8);
    await page.getByRole('button', { name: 'Başla' }).tap();
    await screenIs(page, 'run');
    await page.waitForTimeout(250);
    expect(Math.abs(await playerX(page))).toBeLessThan(0.01);
    await tilt(page, 28);
    await expect.poll(() => playerX(page)).toBeGreaterThan(0.8);
    await tilt(page, -12);
    // Momentum carries on for a moment, so check the direction of travel, not the position.
    await expect.poll(() => page.evaluate(() => window.__game.sim.vx)).toBeLessThan(0);
  });

  test('denied motion permission falls back to touch and says why', async ({ page }) => {
    await page.addInitScript(() => {
      Object.assign(DeviceOrientationEvent, { requestPermission: () => Promise.resolve('denied') });
    });
    await page.goto('/?debug=1&seed=7');
    await page.getByRole('button', { name: 'Başla' }).tap();
    await expect(page.locator('.toast.show')).toContainText('Hareket izni verilmedi');
    await screenIs(page, 'run');
    const { width, height } = page.viewportSize()!;
    await page.locator('#view').dispatchEvent('pointerdown', { pointerId: 5, clientX: width * 0.2, clientY: height / 2 });
    await expect.poll(() => playerX(page)).toBeLessThan(-0.5);
  });

  test('portrait asks to rotate the phone and pauses', async ({ page }) => {
    await page.goto('/?debug=1&seed=7');
    await tilt(page, 0);
    await page.getByRole('button', { name: 'Başla' }).tap();
    await screenIs(page, 'run');
    await page.setViewportSize({ width: 412, height: 839 });
    await expect(page.getByText('Telefonu yan çevir')).toBeVisible();
    await screenIs(page, 'paused');
  });
});
