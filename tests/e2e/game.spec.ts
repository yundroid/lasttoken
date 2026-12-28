import { devices, expect, test, type Page } from '@playwright/test';

interface GameHandle {
  screen: string;
  tutorial: { step: string } | null;
  sim: {
    x: number;
    vx: number;
    z: number;
    crashed: boolean;
    score: number;
    networkActive: boolean;
    lane: number;
    energy: number;
    focusLeft: number;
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
/** Most tests are about real runs, so the first-start lesson counts as done. */
const skipLesson = (page: Page) => page.addInitScript(() => {
  if (localStorage.getItem('last-token')) return;
  localStorage.setItem('last-token', JSON.stringify({ version: 1, tutorialDone: true }));
});
test.beforeEach(async ({ page }, info) => {
  if (!info.title.includes('first start')) await skipLesson(page);
});
/** Records screens and long frames, printed when a test fails: slow machines behave differently. */
test.beforeEach(({ page }) => page.addInitScript(() => {
  const log: string[] = [];
  Object.assign(window, { __timeline: log });
  let last = 0;
  let screen = '';
  const watch = (t: number) => {
    const game = window.__game as GameHandle | undefined;
    if (last && t - last > 250) log.push(`${Math.round(t)}: frame of ${Math.round(t - last)} ms`);
    last = t;
    if (game && game.screen !== screen) {
      screen = game.screen;
      log.push(`${Math.round(t)}: ${screen} at z ${game.sim.z.toFixed(0)}`);
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
}));
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus) {
    console.log(await page.evaluate(() => (window as unknown as { __timeline: string[] }).__timeline.join('\n')));
  }
  expect(errors).toEqual([]);
});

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

test('first start: the lesson teaches, ends in a real run and is not shown again', async ({ page }) => {
  await page.goto('/?debug=1&seed=7');
  await page.getByRole('button', { name: 'Başla' }).click();
  const lesson = page.locator('.lesson');
  await expect(lesson).toHaveText('Sağ ok tuşunu basılı tut');
  await page.keyboard.down('ArrowRight');
  await expect(lesson).toHaveText('Şimdi sol ok tuşunu basılı tut');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowLeft');
  await expect(lesson).toContainText('Bloklardan kaç');
  await page.keyboard.up('ArrowLeft');
  await expect(lesson).toContainText('sahte', { timeout: 30_000 });
  await expect(lesson).toContainText('zaman yavaşlar', { timeout: 30_000 });
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__game.sim.focusLeft)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => window.__game.tutorial), { timeout: 30_000 }).toBeNull();
  await screenIs(page, 'run', 10_000);
  await expect(lesson).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Başla' }).click();
  await screenIs(page, 'run');
  expect(await page.evaluate(() => window.__game.tutorial)).toBeNull();
});

test('first start: the lesson can be skipped and replayed from the settings', async ({ page }) => {
  await page.goto('/?debug=1&seed=7');
  await page.getByRole('button', { name: 'Başla' }).click();
  await page.getByRole('button', { name: 'Geç', exact: true }).click();
  await screenIs(page, 'run', 10_000);
  await page.getByRole('button', { name: 'Duraklat' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Ayarlar' }).click();
  await page.getByRole('button', { name: 'Öğreticiyi oyna' }).click();
  await expect(page.locator('.lesson')).toBeVisible();
});

test('every sound is audible, does not clip and music loops without a seam', async ({ page }) => {
  await page.goto('/?debug=1&seed=7');
  await page.getByRole('button', { name: 'Başla' }).click();
  interface Engine { buffers: Map<string, AudioBuffer>; layers: Map<string, { source: AudioBufferSourceNode }> }
  const engine = () => (window.__game as unknown as { audio: Engine }).audio;
  await page.waitForFunction(`(${engine.toString()})().layers.size === 5`, null, { timeout: 40_000 });
  const stats = await page.evaluate(() => {
    const { buffers, layers } = (window.__game as unknown as { audio: Engine }).audio;
    const all: [string, AudioBuffer, boolean][] = [
      ...[...buffers].map(([n, b]): [string, AudioBuffer, boolean] => [n, b, false]),
      ...[...layers].map(([n, l]): [string, AudioBuffer, boolean] => [n, l.source.buffer!, true]),
    ];
    return all.map(([name, buffer, loop]) => {
      const d = buffer.getChannelData(0);
      let peak = 0;
      for (const v of d) peak = Math.max(peak, Math.abs(v));
      return { name, peak, seam: loop ? Math.abs(d[0]! - d[d.length - 1]!) : 0 };
    });
  });
  expect(stats).toHaveLength(14);
  for (const { name, peak, seam } of stats) {
    expect(peak, name).toBeGreaterThan(0.05);
    expect(peak, name).toBeLessThanOrEqual(1);
    expect(seam, name).toBeLessThan(0.05);
  }
});

/** Puts a save in place before the game loads. */
const withSave = (page: Page, save: object) => page.addInitScript((data) => {
  if (!sessionStorage.getItem('seeded')) localStorage.setItem('last-token', data);
  sessionStorage.setItem('seeded', '1');
}, JSON.stringify({ version: 1, tutorialDone: true, ...save }));
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('last-token')!));

test('workshop: runs earn points, features and looks can be bought and take effect', async ({ page }) => {
  await withSave(page, { progress: { points: 1700, looks: ['dot'], look: 'dot', perks: {} } });
  await page.goto('/?debug=1&seed=7');
  await page.getByRole('button', { name: 'Atölye' }).click();
  await expect(page.locator('.balance')).toHaveText('1.700 puan');
  await page.getByRole('button', { name: 'Hazır zihin: 1.000 puan' }).click();
  await expect(page.locator('.balance')).toHaveText('700 puan');
  await page.getByRole('button', { name: /^Halka/ }).click();
  await expect(page.locator('.toast.show')).toContainText('yetmiyor');
  expect((await saved(page)).progress).toMatchObject({ points: 700, look: 'dot', perks: { readyMind: 1 } });

  await page.locator('.shop-head').getByRole('button', { name: 'Tamam' }).click();
  await page.getByRole('button', { name: 'Başla' }).click();
  await screenIs(page, 'run');
  expect(await page.evaluate(() => window.__game.sim.energy)).toBeGreaterThanOrEqual(0.4);
  await crash(page);
  await screenIs(page, 'result');
  const score = Math.floor(await page.evaluate(() => window.__game.sim.score));
  expect((await saved(page)).progress.points).toBe(700 + score);
  await page.reload();
  await page.getByRole('button', { name: 'Atölye' }).click();
  await expect(page.locator('.balance')).toHaveText(`${(700 + score).toLocaleString('tr')} puan`);
});

test('language can be switched and is remembered', async ({ page }) => {
  await page.goto('/?debug=1&seed=7');
  await page.getByRole('button', { name: 'Ayarlar' }).click();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.locator('.settings').getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Start' }).click();
  await screenIs(page, 'run');
  await expect(page.locator('.speed')).toContainText('tokens/s');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
});

test('layers: every one renders, reaching one unlocks it as a start', async ({ page }) => {
  await page.goto('/?debug=1&seed=7');
  await expect(page.getByRole('button', { name: /^Katman/ })).toBeHidden();
  await page.getByRole('button', { name: 'Başla' }).click();
  await screenIs(page, 'run');
  for (const [z, name] of [[902, 'Bağlantı Ormanı'], [2502, 'Bellek Arşivi'], [4102, 'Rüya Katmanı']] as const) {
    await page.evaluate((to) => {
      const { sim } = window.__game;
      while (sim.z < to) {
        sim.step(0);
        sim.crashed = false;
      }
    }, z);
    await expect(page.locator('.insight.show')).toHaveText(name);
  }
  expect((await saved(page)).reachedLayer).toBe(3);
  await page.reload();
  const choice = page.getByRole('button', { name: /^Katman/ });
  await expect(choice).toHaveText('Katman: Veri Şehri');
  await choice.click();
  await expect(choice).toHaveText('Katman: Bağlantı Ormanı');
  expect((await saved(page)).startLayer).toBe(1);
});

test.describe('phone', () => {
  const { viewport, userAgent, isMobile, hasTouch } = devices['Pixel 7 landscape']!;
  // CI draws without a graphics card. At full phone resolution a frame can take over a second,
  // which the game rightly treats as an interruption (countdown and new neutral grip).
  test.use({ viewport, userAgent, deviceScaleFactor: 1, isMobile, hasTouch });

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

  test('a double tap starts focus once the energy is full', async ({ page }) => {
    await page.goto('/?debug=1&seed=7');
    await tilt(page, 0);
    await page.getByRole('button', { name: 'Başla' }).tap();
    await screenIs(page, 'run');
    const { width, height } = page.viewportSize()!;
    const focusLeft = () => page.evaluate(() => window.__game.sim.focusLeft);
    const doubleTap = () => page.evaluate(([x, y]) => {
      for (let i = 0; i < 2; i++) {
        document.querySelector('#view')!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, clientX: x, clientY: y }));
        window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 5, clientX: x, clientY: y }));
      }
    }, [width * 0.4, height * 0.5]);
    await doubleTap();
    expect(await focusLeft()).toBe(0);
    await page.evaluate(() => { window.__game.sim.energy = 1; });
    await doubleTap();
    expect(await focusLeft()).toBeGreaterThan(2);
    // The end of focus is covered by unit tests; here nobody steers, so the run may end first.
    await expect.poll(focusLeft).toBeLessThan(1.5);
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
