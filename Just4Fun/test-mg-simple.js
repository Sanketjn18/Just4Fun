/**
 * Memory Grid - Step-by-step Manual Test
 */

import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function testMemoryGridStepByStep() {
  console.log('🎮 Memory Grid - Step-by-Step Test\n');
  
  const screenshotsDir = path.join(__dirname, 'test-screenshots');
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir);
  }

  const browser = await puppeteer.launch({ 
    headless: false,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    defaultViewport: { width: 1280, height: 800 }
  });
  
  const page = await browser.newPage();
  const errors = [];

  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', error => errors.push(error.message));

  try {
    // Navigate
    console.log('Navigating to http://localhost:5173/games/memory-grid.html...');
    await page.goto('http://localhost:5173/games/memory-grid.html', { 
      waitUntil: 'networkidle2',
      timeout: 10000 
    });
    await sleep(2000);
    console.log('✅ Page loaded\n');

    // STEP 1: Initial menu
    console.log('STEP 1: Taking screenshot of initial menu...');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-step1-menu.png'),
      fullPage: false
    });
    console.log('✅ Saved: mg-step1-menu.png\n');

    // STEP 2: DIFFICULTY tab
    console.log('STEP 2: Clicking DIFFICULTY tab...');
    await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('*'));
      const diff = all.find(el => el.textContent?.trim() === 'DIFFICULTY');
      if (diff) diff.click();
    });
    await sleep(500);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-step2-difficulty.png')
    });
    console.log('✅ Saved: mg-step2-difficulty.png\n');

    // STEP 3: MODIFIERS tab
    console.log('STEP 3: Clicking MODIFIERS tab...');
    await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('*'));
      const mod = all.find(el => el.textContent?.trim() === 'MODIFIERS');
      if (mod) mod.click();
    });
    await sleep(500);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-step3-modifiers.png')
    });
    console.log('✅ Saved: mg-step3-modifiers.png\n');

    // STEP 4: Back to MODE and click PLAY
    console.log('STEP 4: Going back to MODE tab and clicking PLAY...');
    await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('*'));
      const mode = all.find(el => el.textContent?.trim() === 'MODE');
      if (mode) mode.click();
    });
    await sleep(500);
    
    await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('*'));
      const play = all.find(el => el.textContent?.includes('PLAY'));
      if (play) play.click();
    });
    await sleep(1500);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-step4-round1.png')
    });
    console.log('✅ Saved: mg-step4-round1.png\n');

    // STEP 5: Tiles revealed
    console.log('STEP 5: Waiting for tiles to be revealed (cyan)...');
    await sleep(2500);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-step5-tiles-revealed.png')
    });
    console.log('✅ Saved: mg-step5-tiles-revealed.png\n');

    // STEP 6: Input phase
    console.log('STEP 6: Waiting for input phase...');
    await sleep(3500);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-step6-input-phase.png')
    });
    console.log('✅ Saved: mg-step6-input-phase.png\n');

    // STEP 7: Click tiles
    console.log('STEP 7: Clicking 3 tiles in grid...');
    const canvas = await page.$('canvas');
    if (canvas) {
      const box = await canvas.boundingBox();
      if (box) {
        // Click 3 different positions in the grid area
        await page.mouse.click(box.x + box.width/3, box.y + box.height/2);
        await sleep(300);
        await page.mouse.click(box.x + box.width/2, box.y + box.height/2);
        await sleep(300);
        await page.mouse.click(box.x + 2*box.width/3, box.y + box.height/2);
        await sleep(500);
      }
    }
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-step7-tiles-clicked.png')
    });
    console.log('✅ Saved: mg-step7-tiles-clicked.png\n');

    // STEP 8: Console errors
    console.log('STEP 8: Console Errors Check');
    if (errors.length === 0) {
      console.log('✅ No errors detected\n');
    } else {
      console.log(`❌ Found ${errors.length} error(s):`);
      errors.forEach((err, i) => console.log(`   ${i+1}. ${err}`));
      console.log();
    }

    console.log('═'.repeat(60));
    console.log('✅ All steps completed!');
    console.log('═'.repeat(60));

  } catch (error) {
    console.error('❌ Error:', error.message);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-error.png')
    });
  } finally {
    await sleep(2000);
    await browser.close();
  }
}

testMemoryGridStepByStep().catch(console.error);
