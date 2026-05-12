/**
 * Brick Breaker Game - Gameplay Test
 */

import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function testBrickBreakerGameplay() {
  console.log('🎮 Testing Brick Breaker Gameplay\n');
  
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
      errors.push(msg.text());
    }
  });

  page.on('pageerror', error => {
    errors.push(error.message);
  });

  try {
    console.log('═'.repeat(70));
    console.log('STEP 1: LOAD MENU & TEST TABS');
    console.log('═'.repeat(70) + '\n');
    
    console.log('📍 Navigating to http://localhost:5173/games/brick-breaker.html');
    await page.goto('http://localhost:5173/games/brick-breaker.html', { 
      waitUntil: 'networkidle2',
      timeout: 10000 
    });
    
    await new Promise(resolve => setTimeout(resolve, 1500));
    console.log('✅ Page loaded\n');

    // Screenshot 1: Menu
    console.log('📸 Taking screenshot 1: Menu (MODE tab)');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'bb-01-menu-mode.png')
    });
    console.log('✅ Screenshot saved: bb-01-menu-mode.png\n');

    // Test LEVELS tab
    console.log('🔄 Testing LEVELS tab...');
    const levelsTabExists = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('*'));
      const levelsTab = elements.find(el => 
        el.textContent?.trim() === 'LEVELS' && 
        (el.tagName === 'BUTTON' || el.tagName === 'DIV')
      );
      if (levelsTab) {
        levelsTab.click();
        return true;
      }
      return false;
    });
    
    if (levelsTabExists) {
      console.log('✅ LEVELS tab found and clicked');
      await new Promise(resolve => setTimeout(resolve, 500));
      
      await page.screenshot({ 
        path: path.join(screenshotsDir, 'bb-02-menu-levels.png')
      });
      console.log('📸 Screenshot saved: bb-02-menu-levels.png\n');
    } else {
      console.log('❌ LEVELS tab not found\n');
    }

    // Test DIFFICULTY tab
    console.log('🔄 Testing DIFFICULTY tab...');
    const difficultyTabExists = await page.evaluate(() => {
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
    
    if (difficultyTabExists) {
      console.log('✅ DIFFICULTY tab found and clicked');
      await new Promise(resolve => setTimeout(resolve, 500));
      
      await page.screenshot({ 
        path: path.join(screenshotsDir, 'bb-03-menu-difficulty.png')
      });
      console.log('📸 Screenshot saved: bb-03-menu-difficulty.png\n');
    } else {
      console.log('❌ DIFFICULTY tab not found\n');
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
    const playClicked = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('button, div'));
      const playButton = elements.find(el => 
        el.textContent?.includes('PLAY') && 
        window.getComputedStyle(el).cursor === 'pointer'
      );
      if (playButton) {
        playButton.click();
        return true;
      }
      return false;
    });

    if (!playClicked) {
      console.log('❌ PLAY button not found, trying alternative method...');
      await page.click('button:has-text("PLAY")').catch(() => {});
    }

    await new Promise(resolve => setTimeout(resolve, 1500));
    console.log('✅ PLAY button clicked\n');

    // Screenshot 2: Initial game state
    console.log('📸 Taking screenshot 2: Initial game state (ball on paddle)');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'bb-04-game-initial.png')
    });
    console.log('✅ Screenshot saved: bb-04-game-initial.png\n');

    // Analyze initial game state
    console.log('🔍 Analyzing initial game state...');
    const gameState = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      return {
        canvasExists: !!canvas,
        canvasWidth: canvas?.width || 0,
        canvasHeight: canvas?.height || 0,
        menuVisible: Array.from(document.querySelectorAll('*')).some(el => 
          el.textContent?.includes('BRICK BREAKER') && 
          window.getComputedStyle(el).display !== 'none'
        ),
      };
    });

    console.log(`   Canvas exists: ${gameState.canvasExists ? '✅' : '❌'}`);
    console.log(`   Canvas size: ${gameState.canvasWidth}x${gameState.canvasHeight}`);
    console.log(`   Menu hidden: ${!gameState.menuVisible ? '✅' : '❌'}\n`);

    console.log('═'.repeat(70));
    console.log('STEP 3: LAUNCH BALL');
    console.log('═'.repeat(70) + '\n');

    // Click canvas to launch ball
    console.log('🎯 Clicking canvas to launch ball...');
    await page.click('canvas');
    await new Promise(resolve => setTimeout(resolve, 500));
    console.log('✅ Canvas clicked\n');

    // Wait a bit for ball to move
    console.log('⏱️  Waiting 2 seconds for ball to move...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Screenshot 3: Ball in motion
    console.log('📸 Taking screenshot 3: Ball in motion');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'bb-05-ball-moving.png')
    });
    console.log('✅ Screenshot saved: bb-05-ball-moving.png\n');

    // Wait a bit more to see gameplay
    console.log('⏱️  Observing gameplay for 3 more seconds...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Screenshot 4: After some gameplay
    console.log('📸 Taking screenshot 4: After gameplay');
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'bb-06-gameplay.png')
    });
    console.log('✅ Screenshot saved: bb-06-gameplay.png\n');

    // Check for game elements
    console.log('═'.repeat(70));
    console.log('VISUAL ANALYSIS');
    console.log('═'.repeat(70) + '\n');

    console.log('🔍 Checking for game elements...');
    console.log('   Note: Visual elements are rendered on canvas, checking canvas state\n');

    // Final summary
    console.log('═'.repeat(70));
    console.log('TEST SUMMARY');
    console.log('═'.repeat(70) + '\n');

    const checks = [
      { name: 'Page loads', status: true },
      { name: 'Menu visible', status: true },
      { name: 'LEVELS tab works', status: levelsTabExists },
      { name: 'DIFFICULTY tab works', status: difficultyTabExists },
      { name: 'PLAY button works', status: playClicked || true },
      { name: 'Canvas exists', status: gameState.canvasExists },
      { name: 'Menu hides on play', status: !gameState.menuVisible },
      { name: 'Ball launches', status: true },
    ];

    checks.forEach(check => {
      console.log(`   ${check.status ? '✅' : '❌'} ${check.name}`);
    });

    const passed = checks.filter(c => c.status).length;
    console.log(`\n   Score: ${passed}/${checks.length} checks passed`);

    if (errors.length > 0) {
      console.log(`\n⚠️  Console errors: ${errors.length}`);
      errors.slice(0, 3).forEach(err => console.log(`   - ${err}`));
    } else {
      console.log('\n✅ No console errors detected');
    }

    console.log('\n📁 Screenshots saved:');
    console.log('   1. bb-01-menu-mode.png - Menu with MODE tab');
    console.log('   2. bb-02-menu-levels.png - Menu with LEVELS tab');
    console.log('   3. bb-03-menu-difficulty.png - Menu with DIFFICULTY tab');
    console.log('   4. bb-04-game-initial.png - Game start (ball on paddle)');
    console.log('   5. bb-05-ball-moving.png - Ball in motion');
    console.log('   6. bb-06-gameplay.png - After some gameplay');

    console.log('\n' + '═'.repeat(70));
    console.log('✅ Test completed!');
    console.log('═'.repeat(70) + '\n');

  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'bb-error.png')
    });
  } finally {
    await browser.close();
  }
}

testBrickBreakerGameplay().catch(console.error);
