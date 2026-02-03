import fs from 'fs';
import path from 'path';
import { scrapeGoogleMapsRestaurants, scrapeGoogleMapsMenus } from './scrapers/googleMaps.js';
import { scrapeSwiggyMenus } from './scrapers/swiggy.js';
import { scrapeZomatoMenus } from './scrapers/zomato.js';

const OUTPUT_DIR = path.join(process.cwd(), 'output');

function ensureOutputDirectory() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }
}

function saveAsJSON(data, filename) {
  const filepath = path.join(OUTPUT_DIR, filename);
  fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
  console.log(`\nSaved JSON output to: ${filepath}`);
}

function saveAsCSV(data, filename) {
  if (data.length === 0) {
    console.log('No data to save as CSV');
    return;
  }

  const headers = Object.keys(data[0]);
  const csvRows = [headers.join(',')];

  data.forEach(row => {
    const values = headers.map(header => {
      const value = row[header];
      if (value === null || value === undefined) {
        return '';
      }
      const stringValue = String(value);
      if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    });
    csvRows.push(values.join(','));
  });

  const filepath = path.join(OUTPUT_DIR, filename);
  fs.writeFileSync(filepath, csvRows.join('\n'));
  console.log(`Saved CSV output to: ${filepath}`);
}

async function main() {
  console.log('='.repeat(60));
  console.log('RESTAURANT SCRAPER - SRM University, Potheri, Chennai');
  console.log('='.repeat(60));
  console.log('\n');

  ensureOutputDirectory();

  console.log('STEP 1: Google Maps - Restaurant Discovery');
  console.log('-'.repeat(60));
  const restaurants = await scrapeGoogleMapsRestaurants();
  
  saveAsJSON(restaurants, 'restaurants_discovered.json');
  console.log(`\nDiscovered ${restaurants.length} restaurants\n`);

  console.log('STEP 2: Google Maps - Menu Scraping with OCR');
  console.log('-'.repeat(60));
  const googleMapsMenuData = await scrapeGoogleMapsMenus(restaurants);
  
  saveAsJSON(googleMapsMenuData, 'google_maps_menus.json');
  console.log(`\nScraped ${googleMapsMenuData.length} menu entries from Google Maps\n`);

  console.log('STEP 3: Swiggy - Menu Scraping');
  console.log('-'.repeat(60));
  const swiggyMenuData = await scrapeSwiggyMenus(restaurants);
  
  saveAsJSON(swiggyMenuData, 'swiggy_menus.json');
  console.log(`\nScraped ${swiggyMenuData.length} menu entries from Swiggy\n`);

  console.log('STEP 4: Zomato - Menu Scraping');
  console.log('-'.repeat(60));
  const zomatoMenuData = await scrapeZomatoMenus(restaurants);
  
  saveAsJSON(zomatoMenuData, 'zomato_menus.json');
  console.log(`\nScraped ${zomatoMenuData.length} menu entries from Zomato\n`);

  console.log('STEP 5: Combining and Saving Final Output');
  console.log('-'.repeat(60));
  
  const allMenuData = [
    ...googleMapsMenuData,
    ...swiggyMenuData,
    ...zomatoMenuData
  ];

  saveAsJSON(allMenuData, 'final_output.json');
  saveAsCSV(allMenuData, 'final_output.csv');

  console.log('\n' + '='.repeat(60));
  console.log('SCRAPING COMPLETED');
  console.log('='.repeat(60));
  console.log(`\nTotal restaurants discovered: ${restaurants.length}`);
  console.log(`Total menu entries scraped: ${allMenuData.length}`);
  console.log(`  - Google Maps: ${googleMapsMenuData.length}`);
  console.log(`  - Swiggy: ${swiggyMenuData.length}`);
  console.log(`  - Zomato: ${zomatoMenuData.length}`);
  console.log(`\nOutput files saved in: ${OUTPUT_DIR}`);
  console.log('  - final_output.json');
  console.log('  - final_output.csv');
  console.log('  - restaurants_discovered.json');
  console.log('  - google_maps_menus.json');
  console.log('  - swiggy_menus.json');
  console.log('  - zomato_menus.json');
  console.log('\n');
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
