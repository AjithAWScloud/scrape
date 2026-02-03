import puppeteer from 'puppeteer';

const SEARCH_LOCATION = "SRM University, Potheri, Chennai";

export async function scrapeSwiggyMenus(restaurants) {
  console.log('Starting Swiggy menu scraping...');
  
  const browser = await puppeteer.launch({
    headless: false,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--start-maximized'],
    defaultViewport: null
  });

  const menuData = [];

  for (let i = 0; i < restaurants.length; i++) {
    const restaurant = restaurants[i];
    console.log(`[${i + 1}/${restaurants.length}] Searching Swiggy for: ${restaurant.name}`);

    const page = await browser.newPage();

    try {
      await page.goto('https://www.swiggy.com/', { waitUntil: 'networkidle2', timeout: 60000 });
      await page.waitForTimeout(3000);

      const locationInputSelector = 'input[placeholder*="location" i], input[placeholder*="address" i], input[type="text"]';
      
      try {
        await page.waitForSelector(locationInputSelector, { timeout: 10000 });
        await page.click(locationInputSelector);
        await page.waitForTimeout(1000);
        
        await page.keyboard.down('Control');
        await page.keyboard.press('A');
        await page.keyboard.up('Control');
        await page.keyboard.press('Backspace');
        
        await page.type(locationInputSelector, SEARCH_LOCATION, { delay: 100 });
        await page.waitForTimeout(2000);
        
        const suggestionSelector = 'div[class*="suggestion"], div[role="button"], button';
        const suggestionExists = await page.$(suggestionSelector);
        if (suggestionExists) {
          await page.click(suggestionSelector);
          await page.waitForTimeout(3000);
        } else {
          await page.keyboard.press('Enter');
          await page.waitForTimeout(3000);
        }
      } catch (error) {
        console.log(`  Could not set location, continuing...`);
      }

      const searchIconSelector = 'a[href*="search"], button[aria-label*="search" i], [class*="search"]';
      try {
        await page.waitForSelector(searchIconSelector, { timeout: 5000 });
        await page.click(searchIconSelector);
        await page.waitForTimeout(2000);
      } catch (error) {
        console.log(`  Search icon not found, trying direct navigation...`);
        await page.goto('https://www.swiggy.com/search', { waitUntil: 'networkidle2', timeout: 60000 });
        await page.waitForTimeout(3000);
      }

      const searchInputSelector = 'input[type="text"], input[placeholder*="search" i]';
      await page.waitForSelector(searchInputSelector, { timeout: 10000 });
      await page.type(searchInputSelector, restaurant.name, { delay: 100 });
      await page.waitForTimeout(3000);

      const restaurantFound = await page.evaluate((restaurantName) => {
        const links = Array.from(document.querySelectorAll('a[href*="/restaurants/"]'));
        const matchingLink = links.find(link => {
          const text = link.innerText.toLowerCase();
          const searchName = restaurantName.toLowerCase();
          return text.includes(searchName) || searchName.includes(text);
        });
        
        if (matchingLink) {
          matchingLink.click();
          return true;
        }
        return false;
      }, restaurant.name);

      if (!restaurantFound) {
        console.log(`  Restaurant not found on Swiggy: ${restaurant.name}`);
        menuData.push({
          restaurant_name: restaurant.name,
          source: 'SWIGGY',
          dish_name: 'not_found',
          price: null,
          menu_image_url: null,
          scrape_timestamp: new Date().toISOString()
        });
        await page.close();
        continue;
      }

      console.log(`  Restaurant found, loading menu...`);
      await page.waitForTimeout(5000);

      let scrollAttempts = 0;
      const maxScrolls = 20;
      
      while (scrollAttempts < maxScrolls) {
        await page.evaluate(() => {
          window.scrollBy(0, window.innerHeight);
        });
        await page.waitForTimeout(1500);
        scrollAttempts++;
      }

      const menuItems = await page.evaluate(() => {
        const items = [];
        
        const menuCards = document.querySelectorAll('[class*="styles_itemCard"], [class*="MenuItem"], div[class*="item"]');
        
        menuCards.forEach(card => {
          try {
            const nameElement = card.querySelector('[class*="itemName"], [class*="name"], h3, h4');
            const priceElement = card.querySelector('[class*="price"], [class*="rupee"]');
            
            const name = nameElement ? nameElement.innerText.trim() : null;
            let price = null;
            
            if (priceElement) {
              const priceText = priceElement.innerText.trim();
              const priceMatch = priceText.match(/₹?\s*(\d+(?:,\d+)*(?:\.\d{2})?)/);
              if (priceMatch) {
                price = priceMatch[1];
              }
            }
            
            if (name && price) {
              items.push({ name, price });
            }
          } catch (e) {
            console.error('Error parsing menu item:', e);
          }
        });
        
        return items;
      });

      console.log(`  Found ${menuItems.length} menu items`);

      if (menuItems.length === 0) {
        menuData.push({
          restaurant_name: restaurant.name,
          source: 'SWIGGY',
          dish_name: null,
          price: null,
          menu_image_url: null,
          scrape_timestamp: new Date().toISOString()
        });
      } else {
        menuItems.forEach(item => {
          menuData.push({
            restaurant_name: restaurant.name,
            source: 'SWIGGY',
            dish_name: item.name,
            price: item.price,
            menu_image_url: null,
            scrape_timestamp: new Date().toISOString()
          });
        });
      }

    } catch (error) {
      console.error(`  Error scraping Swiggy for ${restaurant.name}:`, error.message);
      menuData.push({
        restaurant_name: restaurant.name,
        source: 'SWIGGY',
        dish_name: null,
        price: null,
        menu_image_url: null,
        scrape_timestamp: new Date().toISOString()
      });
    } finally {
      await page.close();
    }
  }

  await browser.close();
  return menuData;
}
