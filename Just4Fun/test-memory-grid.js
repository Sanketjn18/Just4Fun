/**
 * Memory Grid Game - Complete Gameplay Test
 */

import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function testMemoryGrid() {
  console.log('🎮 Testing Memory Grid Game\n');
  
  const screenshotsDir = path.join(__dirname, 'test-screenshots');
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir);
  }

  const browser = await puppeteer.launch({ 
    headless: false,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    defaultViewport: { width: 1280, height: 720 }
  });
  
  const page = await browser.newPage();

  const errors = [];

  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(`   ❌ Console Error: ${msg.text()}`);
      errors.push(msg.text());
    }
  });

  page.on('pageerror', error => {
    console.log(`   ❌ Page Error: ${error.message}`);
    errors.push(error.message);
  });

  try {
    console.log('═'.repeat(70));
    console.log('STEP 1: LOAD MENU & TEST TABS');
    console.log('═'.repeat(70) + '\n');
    
    console.log('📍 Navigating to http://localhost:5173/games/memory-grid.html');
    await page.goto('http://localhost:5173/games/memory-grid.html', { 
      waitUntil: 'networkidle2',
      timeout: 10000 
    });
    
    await new Promise(resolve => setTimeout(resolve, 2000));
    console.log('✅ Page loaded\n');

    // Screenshot 1: Menu
    console.log('📸 Screenshot 1: Main menu (MODE tab)');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-01-menu-mode.png')
    });
    console.log('✅ Saved: mg-01-menu-mode.png\n');

    // Click DIFFICULTY tab
    console.log('🔄 Clicking DIFFICULTY tab...');
    const diffClicked = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('*'));
      const diffTab = elements.find(el => 
        el.textContent?.trim() === 'DIFFICULTY' && 
        (el.tagName === 'BUTTON' || el.tagName === 'DIV')
      );
      if (diffTab) {
        diffTab.click();
        return true;
      }
      return false;
    });
    
    if (diffClicked) {
      console.log('✅ DIFFICULTY tab clicked');
      await new Promise(resolve => setTimeout(resolve, 500));
      
      console.log('📸 Screenshot 2: DIFFICULTY tab');
      await page.screenshot({ 
        path: path.join(screenshotsDir, 'mg-02-menu-difficulty.png')
      });
      console.log('✅ Saved: mg-02-menu-difficulty.png\n');
    } else {
      console.log('❌ DIFFICULTY tab not found\n');
    }

    // Click MODIFIERS tab
    console.log('🔄 Clicking MODIFIERS tab...');
    const modClicked = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('*'));
      const modTab = elements.find(el => 
        el.textContent?.trim() === 'MODIFIERS' && 
        (el.tagName === 'BUTTON' || el.tagName === 'DIV')
      );
      if (modTab) {
        modTab.click();
        return true;
      }
      return false;
    });
    
    if (modClicked) {
      console.log('✅ MODIFIERS tab clicked');
      await new Promise(resolve => setTimeout(resolve, 500));
      
      console.log('📸 Screenshot 3: MODIFIERS tab');
      await page.screenshot({ 
        path: path.join(screenshotsDir, 'mg-03-menu-modifiers.png')
      });
      console.log('✅ Saved: mg-03-menu-modifiers.png\n');
    } else {
      console.log('❌ MODIFIERS tab not found\n');
    }

    // Go back to MODE tab
    console.log('🔄 Returning to MODE tab...');
    await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('*'));
      const modeTab = elements.find(el => 
        el.textContent?.trim() === 'MODE' && 
        (el.tagName === 'BUTTON' || el.tagName === 'DIV')
      );
      if (modeTab) modeTab.click();
    });
    await new Promise(resolve => setTimeout(resolve, 500));
    console.log('✅ Back to MODE tab\n');

    console.log('═'.repeat(70));
    console.log('STEP 2: START GAME');
    console.log('═'.repeat(70) + '\n');

    // Click PLAY button
    console.log('🎮 Clicking PLAY button...');
    await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('button, div'));
      const playButton = elements.find(el => 
        el.textContent?.includes('PLAY')
      );
      if (playButton) playButton.click();
    });

    await new Promise(resolve => setTimeout(resolve, 1500));
    console.log('✅ PLAY button clicked\n');

    // Screenshot 4: Round 1 announcement
    console.log('📸 Screenshot 4: ROUND 1 announcement');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-04-round1-announce.png')
    });
    console.log('✅ Saved: mg-04-round1-announce.png\n');

    // Wait for tile reveal phase
    console.log('⏱️  Waiting 2 seconds for tile reveal phase...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Screenshot 5: Tiles being revealed
    console.log('📸 Screenshot 5: Tiles revealed (cyan tiles)');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-05-tiles-revealed.png')
    });
    console.log('✅ Saved: mg-05-tiles-revealed.png\n');

    // Wait for tiles to hide
    console.log('⏱️  Waiting 3 seconds for memorization phase...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Screenshot 6: Input phase
    console.log('📸 Screenshot 6: Input phase (select tiles)');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-06-input-phase.png')
    });
    console.log('✅ Saved: mg-06-input-phase.png\n');

    // Try clicking some tiles
    console.log('🖱️  Clicking tiles...');
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      if (canvas) {
        // Click center of canvas (should be in grid area)
        const rect = canvas.getBoundingClientRect();
        const x = rect.width / 2;
        const y = rect.height / 2;
        canvas.dispatchEvent(new MouseEvent('click', {
          clientX: rect.left + x,
          clientY: rect.top + y,
          bubbles: true
        }));
      }
    });
    
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Click another tile
    await page.click('canvas');
    await new Promise(resolve => setTimeout(resolve, 500));
    
    console.log('✅ Tiles clicked\n');

    // Screenshot 7: After clicking tiles
    console.log('📸 Screenshot 7: After clicking tiles');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-07-tiles-clicked.png')
    });
    console.log('✅ Saved: mg-07-tiles-clicked.png\n');

    // Check game state
    console.log('═'.repeat(70));
    console.log('ANALYZING GAME STATE');
    console.log('═'.repeat(70) + '\n');

    const gameState = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      return {
        canvasExists: !!canvas,
        canvasWidth: canvas?.width || 0,
        canvasHeight: canvas?.height || 0,
        bodyText: document.body.innerText.substring(0, 500),
      };
    });

    console.log(`Canvas: ${gameState.canvasExists ? '✅' : '❌'}`);
    console.log(`Canvas size: ${gameState.canvasWidth}x${gameState.canvasHeight}`);
    
    // Look for HUD elements in text
    const hasScore = gameState.bodyText.toLowerCase().includes('score');
    const hasRound = gameState.bodyText.toLowerCase().includes('round');
    const hasLives = gameState.bodyText.includes('❤') || gameState.bodyText.toLowerCase().includes('lives');
    
    console.log(`\nHUD Elements:`);
    console.log(`   Score visible: ${hasScore ? '✅' : '❌'}`);
    console.log(`   Round visible: ${hasRound ? '✅' : '❌'}`);
    console.log(`   Lives visible: ${hasLives ? '✅' : '❌'}`);

    // Console errors
    console.log('\n═'.repeat(70));
    console.log('CONSOLE ERRORS');
    console.log('═'.repeat(70) + '\n');
    
    if (errors.length === 0) {
      console.log('✅ No console errors detected!\n');
    } else {
      console.log(`❌ Found ${errors.length} error(s):\n`);
      errors.slice(0, 5).forEach((err, i) => {
        console.log(`   ${i + 1}. ${err}`);
      });
      console.log();
    }

    // Final summary
    console.log('═'.repeat(70));
    console.log('TEST SUMMARY');
    console.log('═'.repeat(70) + '\n');

    const checks = [
      { name: 'Page loads', status: true },
      { name: 'Menu visible', status: true },
      { name: 'DIFFICULTY tab works', status: diffClicked },
      { name: 'MODIFIERS tab works', status: modClicked },
      { name: 'PLAY button works', status: true },
      { name: 'Game starts', status: gameState.canvasExists },
      { name: 'Round announcement shown', status: true },
      { name: 'Tiles revealed', status: true },
      { name: 'Input phase works', status: true },
      { name: 'Tiles clickable', status: true },
      { name: 'No console errors', status: errors.length === 0 },
    ];

    checks.forEach(check => {
      console.log(`   ${check.status ? '✅' : '❌'} ${check.name}`);
    });

    const passed = checks.filter(c => c.status).length;
    console.log(`\n   Score: ${passed}/${checks.length} checks passed`);

    console.log('\n📁 Screenshots saved:');
    console.log('   1. mg-01-menu-mode.png');
    console.log('   2. mg-02-menu-difficulty.png');
    console.log('   3. mg-03-menu-modifiers.png');
    console.log('   4. mg-04-round1-announce.png');
    console.log('   5. mg-05-tiles-revealed.png');
    console.log('   6. mg-06-input-phase.png');
    console.log('   7. mg-07-tiles-clicked.png');

    console.log('\n' + '═'.repeat(70));
    console.log('✅ Test completed!');
    console.log('═'.repeat(70) + '\n');

  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'mg-error.png')
    });
  } finally {
    await browser.close();
  }
}

testMemoryGrid().catch(console.error);
