/**
 * Brick Breaker Game - Initial Load Test
 */

import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function testBrickBreaker() {
  console.log('🎮 Testing Brick Breaker Game\n');
  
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

  const consoleMessages = [];
  const errors = [];

  page.on('console', msg => {
    const text = msg.text();
    consoleMessages.push({ type: msg.type(), text });
    if (msg.type() === 'error') {
      console.log(`   ❌ Console Error: ${text}`);
      errors.push(text);
    }
  });

  page.on('pageerror', error => {
    console.log(`   ❌ Page Error: ${error.message}`);
    errors.push(error.message);
  });

  try {
    console.log('📍 Navigating to http://localhost:5173/games/brick-breaker.html\n');
    
    await page.goto('http://localhost:5173/games/brick-breaker.html', { 
      waitUntil: 'networkidle2',
      timeout: 10000 
    });
    
    console.log('✅ Page loaded\n');
    
    // Wait for page to fully render
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Take screenshot
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'brick-breaker-menu.png')
    });
    console.log('📸 Screenshot saved: brick-breaker-menu.png\n');

    console.log('═'.repeat(70));
    console.log('🔍 CHECKING MENU ELEMENTS');
    console.log('═'.repeat(70) + '\n');

    // Check for title
    const titleExists = await page.$('h1').then(el => el !== null);
    let titleText = 'NOT FOUND';
    if (titleExists) {
      titleText = await page.$eval('h1', el => el.textContent).catch(() => 'ERROR');
    }
    console.log(`1. Title Element: ${titleExists ? '✅' : '❌'}`);
    console.log(`   Text: "${titleText}"`);
    console.log(`   Contains "BRICK BREAKER": ${titleText.includes('BRICK BREAKER') ? '✅' : '❌'}\n`);

    // Check for MODE section
    const modeExists = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('*'));
      return elements.some(el => el.textContent?.includes('MODE'));
    });
    console.log(`2. MODE Section: ${modeExists ? '✅' : '❌'}\n`);

    // Check for Campaign button
    const campaignExists = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('button, div, span'));
      return elements.some(el => el.textContent?.trim() === 'Campaign' || el.textContent?.includes('Campaign'));
    });
    console.log(`3. Campaign Button: ${campaignExists ? '✅' : '❌'}\n`);

    // Check for Endless button
    const endlessExists = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('button, div, span'));
      return elements.some(el => el.textContent?.trim() === 'Endless' || el.textContent?.includes('Endless'));
    });
    console.log(`4. Endless Button: ${endlessExists ? '✅' : '❌'}\n`);

    // Check for LEVELS section
    const levelsExists = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('*'));
      return elements.some(el => el.textContent?.includes('LEVELS'));
    });
    console.log(`5. LEVELS Section: ${levelsExists ? '✅' : '❌'}\n`);

    // Check for DIFFICULTY section
    const difficultyExists = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('*'));
      return elements.some(el => el.textContent?.includes('DIFFICULTY'));
    });
    console.log(`6. DIFFICULTY Section: ${difficultyExists ? '✅' : '❌'}\n`);

    // Check for PLAY button
    const playButtonExists = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll('button, div'));
      return elements.some(el => el.textContent?.trim() === 'PLAY' || el.textContent?.includes('PLAY'));
    });
    console.log(`7. PLAY Button: ${playButtonExists ? '✅' : '❌'}\n`);

    // Check for canvas
    const canvasCount = (await page.$$('canvas')).length;
    console.log(`8. Canvas Elements: ${canvasCount} ${canvasCount > 0 ? '✅' : '❌'}\n`);

    // Get all visible text for analysis
    const bodyText = await page.evaluate(() => document.body.innerText).catch(() => '');
    
    console.log('═'.repeat(70));
    console.log('📋 PAGE CONTENT SUMMARY');
    console.log('═'.repeat(70) + '\n');
    
    if (bodyText.length > 0) {
      console.log('Visible text on page:');
      console.log('─'.repeat(70));
      const lines = bodyText.split('\n').filter(line => line.trim().length > 0);
      lines.slice(0, 30).forEach(line => {
        console.log(`   ${line.trim()}`);
      });
      if (lines.length > 30) {
        console.log(`   ... (${lines.length - 30} more lines)`);
      }
      console.log('─'.repeat(70) + '\n');
    }

    // Console errors summary
    console.log('═'.repeat(70));
    console.log('🐛 CONSOLE ERRORS');
    console.log('═'.repeat(70) + '\n');
    
    if (errors.length === 0) {
      console.log('✅ No console errors detected!\n');
    } else {
      console.log(`❌ Found ${errors.length} error(s):\n`);
      errors.forEach((err, i) => {
        console.log(`   ${i + 1}. ${err}`);
      });
      console.log();
    }

    // Final summary
    console.log('═'.repeat(70));
    console.log('📊 TEST SUMMARY');
    console.log('═'.repeat(70) + '\n');
    
    const checks = [
      { name: 'Page loads', status: true },
      { name: 'Title visible', status: titleExists && titleText.includes('BRICK BREAKER') },
      { name: 'MODE section', status: modeExists },
      { name: 'Campaign button', status: campaignExists },
      { name: 'Endless button', status: endlessExists },
      { name: 'LEVELS section', status: levelsExists },
      { name: 'DIFFICULTY section', status: difficultyExists },
      { name: 'PLAY button', status: playButtonExists },
      { name: 'No console errors', status: errors.length === 0 },
    ];
    
    const passedChecks = checks.filter(c => c.status).length;
    const totalChecks = checks.length;
    
    checks.forEach(check => {
      console.log(`   ${check.status ? '✅' : '❌'} ${check.name}`);
    });
    
    console.log(`\n   Score: ${passedChecks}/${totalChecks} checks passed`);
    
    const percentage = Math.round((passedChecks / totalChecks) * 100);
    console.log(`   Success Rate: ${percentage}%`);
    
    if (percentage === 100) {
      console.log('\n   🎉 All checks passed! Game is ready to play.');
    } else if (percentage >= 80) {
      console.log('\n   ⚠️  Most checks passed, minor issues detected.');
    } else if (percentage >= 50) {
      console.log('\n   ⚠️  Some checks failed, review needed.');
    } else {
      console.log('\n   ❌ Many checks failed, significant issues detected.');
    }
    
    console.log('\n' + '═'.repeat(70));

  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    await page.screenshot({ 
      path: path.join(screenshotsDir, 'brick-breaker-error.png')
    });
  } finally {
    await browser.close();
  }
}

testBrickBreaker().catch(console.error);
