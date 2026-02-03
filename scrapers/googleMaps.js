import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { createWorker } from 'tesseract.js';
import axios from 'axios';

const SEARCH_LOCATION = "SRM University, Potheri, Chennai";
const TARGET_RESTAURANT_COUNT = 20;

export async function scrapeGoogleMapsRestaurants() {
  console.log('Starting Google Maps restaurant discovery...');
  
  const browser = await puppeteer.launch({
    headless: false,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--start-maximized'],
    defaultViewport: null
  });

  const page = await browser.newPage();
  const restaurants = [];

  try {
    await page.goto('https://www.google.com/maps', { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForTimeout(2000);

    const searchBoxSelector = '#searchboxinput';
    await page.waitForSelector(searchBoxSelector, { timeout: 10000 });
    
    const searchQuery = `restaurants near ${SEARCH_LOCATION}`;
    await page.type(searchBoxSelector, searchQuery, { delay: 100 });
    await page.keyboard.press('Enter');
    
    await page.waitForTimeout(5000);

    let previousCount = 0;
    let noNewResultsCount = 0;
    const maxScrollAttempts = 50;
    let scrollAttempts = 0;

    while (restaurants.length < TARGET_RESTAURANT_COUNT && scrollAttempts < maxScrollAttempts) {
      const results = await page.evaluate(() => {
        const items = [];
        const elements = document.querySelectorAll('div[role="article"]');
        
        elements.forEach(element => {
          try {
            const linkElement = element.querySelector('a[href*="/maps/place/"]');
            if (!linkElement) return;

            const nameElement = element.querySelector('div.fontHeadlineSmall');
            const addressElement = element.querySelector('div.fontBodyMedium');
            
            const name = nameElement ? nameElement.innerText.trim() : null;
            const url = linkElement ? linkElement.href : null;
            const address = addressElement ? addressElement.innerText.trim() : null;

            if (name && url) {
              items.push({ name, url, address });
            }
          } catch (e) {
            console.error('Error parsing element:', e);
          }
        });
        
        return items;
      });

      results.forEach(result => {
        if (!restaurants.find(r => r.url === result.url)) {
          restaurants.push(result);
        }
      });

      console.log(`Found ${restaurants.length} unique restaurants so far...`);

      if (restaurants.length === previousCount) {
        noNewResultsCount++;
        if (noNewResultsCount >= 3) {
          console.log('No new results after multiple scrolls. Stopping.');
          break;
        }
      } else {
        noNewResultsCount = 0;
      }

      previousCount = restaurants.length;

      await page.evaluate(() => {
        const scrollableDiv = document.querySelector('div[role="feed"]');
        if (scrollableDiv) {
          scrollableDiv.scrollTop = scrollableDiv.scrollHeight;
        }
      });

      await page.waitForTimeout(3000);
      scrollAttempts++;
    }

    console.log(`Total restaurants discovered: ${restaurants.length}`);

  } catch (error) {
    console.error('Error during Google Maps scraping:', error);
  } finally {
    await browser.close();
  }

  return restaurants.slice(0, TARGET_RESTAURANT_COUNT);
}

export async function scrapeGoogleMapsMenus(restaurants) {
  console.log('Starting Google Maps menu scraping...');
  
  const browser = await puppeteer.launch({
    headless: false,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--start-maximized'],
    defaultViewport: null
  });

  const menuData = [];
  const menuImagesDir = path.join(process.cwd(), 'menu_images');
  
  if (!fs.existsSync(menuImagesDir)) {
    fs.mkdirSync(menuImagesDir, { recursive: true });
  }

  for (let i = 0; i < restaurants.length; i++) {
    const restaurant = restaurants[i];
    console.log(`[${i + 1}/${restaurants.length}] Checking menu for: ${restaurant.name}`);

    const page = await browser.newPage();

    try {
      await page.goto(restaurant.url, { waitUntil: 'networkidle2', timeout: 60000 });
      await page.waitForTimeout(3000);

      const menuTabExists = await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button[role="tab"]'));
        return buttons.some(btn => btn.innerText.toLowerCase().includes('menu'));
      });

      if (menuTabExists) {
        console.log(`  Menu tab found for ${restaurant.name}`);
        
        await page.evaluate(() => {
          const buttons = Array.from(document.querySelectorAll('button[role="tab"]'));
          const menuButton = buttons.find(btn => btn.innerText.toLowerCase().includes('menu'));
          if (menuButton) menuButton.click();
        });

        await page.waitForTimeout(3000);

        let scrollAttempts = 0;
        const maxScrolls = 10;
        
        while (scrollAttempts < maxScrolls) {
          await page.evaluate(() => {
            const scrollableDiv = document.querySelector('div[role="main"]');
            if (scrollableDiv) {
              scrollableDiv.scrollTop = scrollableDiv.scrollHeight;
            }
          });
          await page.waitForTimeout(2000);
          scrollAttempts++;
        }

        const menuImages = await page.evaluate(() => {
          const images = [];
          const imgElements = document.querySelectorAll('img[src*="googleusercontent"]');
          
          imgElements.forEach(img => {
            if (img.src && img.src.includes('googleusercontent')) {
              images.push(img.src);
            }
          });
          
          return [...new Set(images)];
        });

        console.log(`  Found ${menuImages.length} menu images`);

        for (let j = 0; j < menuImages.length; j++) {
          const imageUrl = menuImages[j];
          const sanitizedName = restaurant.name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
          const imagePath = path.join(menuImagesDir, `${sanitizedName}_${j}.jpg`);

          try {
            const response = await axios.get(imageUrl, { responseType: 'arraybuffer' });
            fs.writeFileSync(imagePath, response.data);
            console.log(`  Downloaded image ${j + 1}/${menuImages.length}`);

            const worker = await createWorker('eng');
            const { data: { text } } = await worker.recognize(imagePath);
            await worker.terminate();

            const priceMatches = text.match(/₹\s*\d+(?:,\d+)*(?:\.\d{2})?|\d+(?:,\d+)*(?:\.\d{2})?\s*₹/g);
            const prices = priceMatches ? priceMatches.map(p => p.trim()) : [];

            menuData.push({
              restaurant_name: restaurant.name,
              source: 'GOOGLE_MAPS',
              dish_name: null,
              price: prices.length > 0 ? prices.join(', ') : null,
              menu_image_url: imageUrl,
              ocr_text: text.trim(),
              scrape_timestamp: new Date().toISOString()
            });

          } catch (error) {
            console.error(`  Error processing image ${j + 1}:`, error.message);
          }
        }

      } else {
        console.log(`  No menu tab found for ${restaurant.name}`);
        menuData.push({
          restaurant_name: restaurant.name,
          source: 'GOOGLE_MAPS',
          dish_name: null,
          price: null,
          menu_image_url: null,
          ocr_text: null,
          scrape_timestamp: new Date().toISOString()
        });
      }

    } catch (error) {
      console.error(`  Error scraping menu for ${restaurant.name}:`, error.message);
      menuData.push({
        restaurant_name: restaurant.name,
        source: 'GOOGLE_MAPS',
        dish_name: null,
        price: null,
        menu_image_url: null,
        ocr_text: null,
        scrape_timestamp: new Date().toISOString()
      });
    } finally {
      await page.close();
    }
  }

  await browser.close();
  return menuData;
}
